import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { appendEvent, openLocal, readEvents, type Db } from "@/lib/db";
import { commit, DraftGone, takeTurn, type Services, type Worker } from "@/lib/engine";
import { currentDays, verifyChain } from "@/lib/ledger";
import { PHRASES } from "@/lib/phrases";
import type { Understood, Answer } from "@/lib/understand";
import { talking, wav } from "./helpers";

let db: Db; let w: Worker; let now: Date;
const T = "2026-12-25";
type Script = { hears: string; log?: Understood; answer?: [Answer, number] };
const entry = (o: Partial<Understood["entries"][number]> = {}): Understood => ({ intent: "log", entries: [{ date: T, day: "full", day_words: "", overtime_hours: 0, overtime_words: "", money: [], ...o }] });
const paid = (rupees: number, kind: "wages" | "advance" | "not_clear" = "wages") => [{ rupees, kind, words: "" }];
const say = (s: Script, audio = talking(1)) => takeTurn(db, w, audio, {}, {
  transcribe: async () => ({ text: s.hears, words: [] }),
  understand: async () => s.log ?? { intent: "other", entries: [] },
  readAnswer: async () => ({ answer: s.answer?.[0] ?? "unclear", p: s.answer?.[1] ?? 1 }),
  now: () => now,
} as Services);
const days = async () => currentDays(await readEvents(db, w.jobId));

beforeAll(async () => { db = await openLocal(); });
beforeEach(async () => {
  now = new Date("2026-12-25T12:00:00Z");
  w = { id: randomUUID(), jobId: randomUUID(), lang: "od" };
  await db.query("insert into worker(id, token_hash, lang, consent_at) values($1,$2,'od',now())", [w.id, randomUUID()]);
  await db.query("insert into job(id, worker_id) values($1,$2)", [w.jobId, w.id]);
  await db.tx((q) => appendEvent(q, w.jobId, { type: "job_created", contractorName: "Mahesh", contractorPhone: null, site: null, ratePaise: 60_000, overtimePaisePerHour: null }));
});

describe("a normal day", () => {
  test("nothing is saved until the worker agrees", async () => {
    const r = await say({ hears: "...", log: entry({ money: paid(200) }) });
    expect(r.outcome).toBe("confirm");
    expect(r.say).toContain("200");
    expect(await days()).toEqual([]);
    expect((await say({ hears: "ହଁ", answer: ["yes", 0.99] })).outcome).toBe("saved");
    expect(await days()).toMatchObject([{ date: T, day: "full", paidPaise: 20_000 }]);
    expect(verifyChain(await readEvents(db, w.jobId)).ok).toBe(true);
  });
  test("asks when the day is missing, then keeps the money", async () => {
    expect((await say({ hears: ".", log: entry({ day: "not_said", money: paid(500) }) })).say).toBe(PHRASES.od.askDay(PHRASES.od.today));
    expect((await say({ hears: ".", log: entry({ day: "half", money: paid(500) }) })).say).toContain("500");
  });
  test("asks if unclear money was wages or an advance", async () => {
    expect((await say({ hears: ".", log: entry({ money: paid(500, "not_clear") }) })).outcome).toBe("ask");
  });
});

describe("answers", () => {
  beforeEach(async () => { await say({ hears: ".", log: entry({ money: paid(500) }) }); });
  test("an unsure yes is not a yes", async () => {
    const r = await say({ hears: "hmm", answer: ["yes", 0.84] });
    expect(r).toMatchObject({ outcome: "confirm", say: PHRASES.od.yesOrNo });
    expect(await days()).toEqual([]);
  });
  test("no asks what to change, and the fix is read back again", async () => {
    expect((await say({ hears: "ନା", answer: ["no", 0.9] })).say).toBe(PHRASES.od.askChange);
    expect((await say({ hears: ".", log: entry({ money: paid(300) }) })).say).toContain("300");
    expect(await days()).toEqual([]);
  });
  test("yes with a new amount is a change, not a yes", async () => {
    const r = await say({ hears: ".", answer: ["change", 0.7], log: entry({ money: paid(300) }) });
    expect(r.outcome).toBe("confirm");
    expect(await days()).toEqual([]);
  });
  test("silence keeps the question open", async () => {
    const r = await say({ hears: "" });
    expect(r).toMatchObject({ say: PHRASES.od.notHeard, draft: { stage: "confirming" } });
  });
  test("silence is never a yes, even if speech recognition invents one", async () => {
    const r = await say({ hears: "ହଁ", answer: ["yes", 1] }, wav(2));
    expect(r).toMatchObject({ outcome: "ask", say: PHRASES.od.notHeard, draft: { stage: "confirming" } });
    expect(await days()).toEqual([]);
  });
  test("asking for the balance midway does not lose the note", async () => {
    const r = await say({ hears: ".", answer: ["change", 0.9], log: { intent: "balance", entries: [] } });
    expect(r).toMatchObject({ outcome: "balance", draft: { stage: "confirming" } });
  });
  test("a yes half an hour later does not save an old note", async () => {
    now = new Date(now.getTime() + 31 * 60_000);
    await say({ hears: "ହଁ", answer: ["yes", 1] });
    expect(await days()).toEqual([]);
  });
});

describe("changing a saved day", () => {
  const save = async (log: Understood) => { await say({ hears: ".", log }); await say({ hears: "ହଁ", answer: ["yes", 1] }); };
  test("evening money is added without erasing the morning's note", async () => {
    await save(entry({ overtime_hours: 2 }));
    await save(entry({ day: "not_said", money: paid(400) }));
    expect(await days()).toMatchObject([{ day: "full", overtimeHours: 2, paidPaise: 40_000, edits: 1 }]);
  });
  test("a payment can be corrected to nothing", async () => {
    await save(entry({ money: paid(200) }));
    const r = await say({ hears: ".", log: entry() });
    expect(r.say).toContain(PHRASES.od.changes);
    await say({ hears: ".", answer: ["change", 1], log: entry() });
    await say({ hears: "ହଁ", answer: ["yes", 1] });
    expect(await days()).toMatchObject([{ paidPaise: 0 }]);
  });
  test("the first version stays in the ledger", async () => {
    await save(entry({ money: paid(200) }));
    await save(entry({ money: paid(300) }));
    const e = await readEvents(db, w.jobId);
    expect(e).toHaveLength(3);
    expect(e[2]!.body).toMatchObject({ replaces: e[1]!.id, paidPaise: 30_000 });
  });
});

describe("safety", () => {
  const draftId = async () => (await say({ hears: ".", log: entry({ money: paid(100) }) })).draft!.id;
  const tap = { method: "tap" as const, source: null, probability: null };
  test("a double tap saves once", async () => {
    const id = await draftId();
    const r = await Promise.allSettled([commit(db, w.jobId, id, tap, now), commit(db, w.jobId, id, tap, now)]);
    expect(r.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await readEvents(db, w.jobId)).toHaveLength(2);
  });
  test("agreeing to a note that has since changed is refused", async () => {
    const old = await draftId();
    await say({ hears: ".", answer: ["change", 1], log: entry({ money: paid(900) }) });
    await expect(commit(db, w.jobId, old, tap, now)).rejects.toBeInstanceOf(DraftGone);
  });
  test("the database itself refuses edits and deletes", async () => {
    await expect(db.query("update event set body='{}'")).rejects.toThrow(/cannot be changed/);
    await expect(db.query("delete from event")).rejects.toThrow(/cannot be changed/);
  });
});
