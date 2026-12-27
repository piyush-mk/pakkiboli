import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { appendEvent, openLocal, readEvents, type Db } from "@/lib/db";
import { commit, DraftGone, START, takeTurn, terms, type Services, type Worker } from "@/lib/engine";
import { balance, currentDays, verifyChain } from "@/lib/ledger";
import { PHRASES } from "@/lib/phrases";
import type { EventBody, PayShare } from "@/lib/types";
import type { Understood, Answer, TopUp } from "@/lib/understand";
import { talking, wav } from "./helpers";

let db: Db; let w: Worker; let now: Date;
const T = "2026-12-25";
type Script = { hears: string; log?: Understood; answer?: [Answer, number]; topUp?: TopUp };
const entry = (o: Partial<Understood["entries"][number]> = {}): Understood => ({ intent: "log", entries: [{ date: T, day: "full", day_words: "", overtime_hours: 0, overtime_words: "", money: [], ...o }] });
const paid = (rupees: number, kind: "wages" | "advance" | "not_clear" = "wages") => [{ rupees, kind, words: "" }];
const say = (s: Script, audio = talking(1)) => takeTurn(db, w, audio, {}, {
  transcribe: async () => ({ text: s.hears, words: [] }),
  understand: async () => s.log ?? { intent: "other", entries: [] },
  readAnswer: async () => ({ answer: s.answer?.[0] ?? "unclear", p: s.answer?.[1] ?? 1 }),
  readTopUp: async () => ({ answer: s.topUp ?? "unclear", p: 1 }),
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
  test("money alone is written down, then the work is asked about and added", async () => {
    expect((await say({ hears: ".", log: entry({ day: "not_said", money: paid(500) }) })).outcome).toBe("confirm");
    expect((await say({ hears: "ହଁ", answer: ["yes", 1] })).say).toBe(`${PHRASES.od.saved} ${PHRASES.od.askDay(PHRASES.od.today)}`);
    expect(await days()).toMatchObject([{ day: "unsaid", paidPaise: 50_000 }]);
    await say({ hears: ".", log: entry({ day: "half" }) });
    await say({ hears: "ହଁ", answer: ["yes", 1] });
    expect(await days()).toMatchObject([{ day: "half", paidPaise: 50_000 }]);
  });
  test("overtime alone still asks about the day", async () => {
    expect((await say({ hears: ".", log: entry({ day: "not_said", overtime_hours: 2 }) })).say).toBe(PHRASES.od.askDay(PHRASES.od.today));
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
    await save(entry({ money: [{ ...paid(300)[0]!, adds: "total" }] }));
    const e = await readEvents(db, w.jobId);
    expect(e).toHaveLength(3);
    expect(e[2]!.body).toMatchObject({ replaces: e[1]!.id, paidPaise: 30_000 });
  });
});

describe("part payments", () => {
  const save = async (log: Understood) => { await say({ hears: ".", log }); return say({ hears: "ହଁ", answer: ["yes", 1] }); };
  const share = (s: PayShare) => [{ rupees: 0, kind: "wages" as const, words: "", share: s }];
  const more = (rupees: number) => [{ ...paid(rupees)[0]!, adds: "more" as const }];
  const got = async () => (await days()).map((d) => d.paidPaise / 100);

  test("half the day's pay is worked out from the rate", async () => {
    expect((await say({ hears: ".", log: entry({ money: share("half_day_pay") }) })).say).toContain("300");
    await say({ hears: "ହଁ", answer: ["yes", 1] });
    expect(await got()).toEqual([300]);
  });
  test("full pay for a half day is half the rate", async () => {
    await save(entry({ day: "half", money: share("day_pay") }));
    expect(await got()).toEqual([300]);
  });
  test("half pay waits until the day is known", async () => {
    expect((await say({ hears: ".", log: entry({ day: "not_said", money: share("half_day_pay") }) })).say).toBe(PHRASES.od.askDay(PHRASES.od.today));
    expect((await say({ hears: ".", log: entry({ money: share("half_day_pay") }) })).say).toContain("300");
  });
  test("everything cleared pays old days and today", async () => {
    await save(entry({ date: "2026-12-23", money: paid(100) }));
    await save(entry({ date: "2026-12-24", day: "half" }));
    await save(entry({ money: share("all_due") }));
    const d = await days();
    expect(d.at(-1)!.paidPaise).toBe(140_000);
    expect(balance(d, { ratePaise: 60_000, overtimePaisePerHour: null }).duePaise).toBe(0);
  });
  test("the rest of the money the same evening is added to the morning's", async () => {
    await save(entry({ money: paid(200) }));
    await save(entry({ day: "not_said", money: share("all_due") }));
    expect(await got()).toEqual([600]);
  });
  test("nothing due means we ask how much, never write zero", async () => {
    await save(entry({ money: paid(600) }));
    expect((await say({ hears: ".", log: entry({ day: "not_said", money: share("all_due") }) }))).toMatchObject({ outcome: "ask", say: PHRASES.od.askAmount });
  });
  test("some money with no amount is asked about, then filled in", async () => {
    expect((await say({ hears: ".", log: entry({ money: share("not_said") }) })).say).toBe(PHRASES.od.askAmount);
    await save(entry({ money: paid(150) }));
    expect(await got()).toEqual([150]);
  });
  test("300 more is added to 200", async () => {
    await save(entry({ money: paid(200) }));
    await save(entry({ day: "not_said", money: more(300) }));
    expect(await got()).toEqual([500]);
  });
  test.each([["more", 500], ["total", 300]] as const)("a second amount is asked about: %s", async (topUp, want) => {
    await save(entry({ money: paid(200) }));
    expect((await say({ hears: ".", log: entry({ day: "not_said", money: paid(300) }) })).say).toBe(PHRASES.od.askMore("200", "300"));
    expect((await say({ hears: ".", topUp })).say).toContain(String(want));
    await say({ hears: "ହଁ", answer: ["yes", 1] });
    expect(await got()).toEqual([want]);
  });
  test("an unclear reply asks again and saves nothing", async () => {
    await save(entry({ money: paid(200) }));
    await say({ hears: ".", log: entry({ day: "not_said", money: paid(300) }) });
    expect((await say({ hears: ".", topUp: "unclear" }))).toMatchObject({ outcome: "ask", say: PHRASES.od.askMore("200", "300") });
    expect(await got()).toEqual([200]);
  });
});

describe("pay changes and old dues", () => {
  const event = (b: EventBody) => db.tx((q) => appendEvent(q, w.jobId, b));
  const save = async (log: Understood) => { await say({ hears: ".", log }); return say({ hears: "ହଁ", answer: ["yes", 1] }); };
  const due = async () => { const e = await readEvents(db, w.jobId); return balance(currentDays(e), terms(e)).duePaise / 100; };
  const pay = (from: string, rate: number) => event({ type: "pay_changed", from, ratePaise: rate * 100, overtimePaisePerHour: 10_000 });

  test("new pay counts from its day and leaves earlier days alone", async () => {
    await save(entry({ date: "2026-12-24" }));
    await pay(T, 700);
    await save(entry({ overtime_hours: 1 }));
    expect(await due()).toBe(600 + 700 + 100);
  });
  test("pay for all days replaces every earlier rate", async () => {
    await save(entry({ date: "2026-12-24" }));
    await pay(T, 700);
    await pay(START, 650);
    await save(entry());
    expect(await due()).toBe(1300);
  });
  test("half pay uses the rate of that day", async () => {
    await pay(T, 700);
    const half = [{ rupees: 0, kind: "wages" as const, words: "", share: "half_day_pay" as const }];
    await save(entry({ date: "2026-12-24", money: half }));
    await save(entry({ money: half }));
    expect((await days()).map((d) => d.paidPaise / 100)).toEqual([300, 350]);
  });
  test("money owed from before is added, and 'all cleared' includes it", async () => {
    await event({ type: "old_dues", paise: 200_000 });
    await save(entry());
    expect(await due()).toBe(2600);
    await save(entry({ money: [{ rupees: 0, kind: "wages", words: "", share: "all_due" }] }));
    expect(await due()).toBe(0);
  });
  test("extra taken before is subtracted, and can be corrected", async () => {
    await event({ type: "old_dues", paise: -50_000 });
    await save(entry());
    expect(await due()).toBe(100);
    await event({ type: "old_dues", paise: 0 });
    expect(await due()).toBe(600);
  });
  test("asked which days are unpaid, it names them", async () => {
    await save(entry({ date: "2026-12-24", money: paid(250) }));
    await save(entry());
    const r = await say({ hears: ".", log: { intent: "unpaid", entries: [] } });
    expect(r.outcome).toBe("balance");
    for (const x of [PHRASES.od.yesterday, "350", PHRASES.od.today, "600"]) expect(r.say).toContain(x);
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
