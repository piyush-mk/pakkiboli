import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { appendEvent, openLocal, readEvents, type Db } from "@/lib/db";
import { currentDays, standing, verifyChain } from "@/lib/ledger";
import { acceptTheirs, answerDay, clipsInLedger, createShare, DeadLink, forContractor, openShare, Outdated, readShared, type Opened } from "@/lib/shares";
import type { DayFacts, EventBody } from "@/lib/types";

let db: Db; let job: string; let o: Opened;
const T = "2026-12-25";
const src = (clipId: string) => ({ clipId, sha256: "x", start: 0, end: 1 });
const facts = (f: Partial<DayFacts> = {}): DayFacts => ({ day: "full", overtimeHours: 0, paidPaise: 20_000, advancePaise: 0, ...f });
const log = (f: Partial<DayFacts> = {}, date = T) => db.tx((q) => appendEvent(q, job, { type: "day_logged", date, ...facts(f), sources: { day: src("clip-day"), paid: src("clip-paid") }, replaces: null, readBack: "", confirmation: { method: "voice", source: src("clip-yes"), probability: 1 } }));
const now = async () => { const e = await readEvents(db, job); const d = currentDays(e).find((x) => x.date === T)!; return { ...d, ...standing(e, d) }; };

beforeAll(async () => { db = await openLocal(); });
beforeEach(async () => {
  const w = randomUUID(); job = randomUUID();
  await db.query("insert into worker(id, token_hash, lang, consent_at, name) values($1,$2,'od',now(),'ରମେଶ')", [w, randomUUID()]);
  await db.query("insert into job(id, worker_id) values($1,$2)", [job, w]);
  await db.tx((q) => appendEvent(q, job, { type: "job_created", contractorName: "ମହେଶ", contractorPhone: "9876543210", site: null, ratePaise: 60_000, overtimePaisePerHour: null } as EventBody));
  o = await openShare(db, await createShare(db, job, "contractor", false), "contractor");
});

describe("where the two sides stand", () => {
  test("waiting, then agreed", async () => {
    const e = await log();
    expect((await now()).status).toBe("waiting");
    await answerDay(db, o, e.id, null);
    expect((await now()).status).toBe("agreed");
  });
  test("a different version is kept beside the worker's, and never replaces it", async () => {
    const e = await log();
    await answerDay(db, o, e.id, facts({ day: "half" }));
    expect(await now()).toMatchObject({ day: "full", status: "disputed", theirs: { day: "half" } });
  });
  test("saying 'different' with the same facts is agreeing", async () => {
    await answerDay(db, o, (await log()).id, facts());
    expect((await now()).status).toBe("agreed");
  });
  test("an agreement does not carry over to a changed amount", async () => {
    await answerDay(db, o, (await log()).id, null);
    await log({ paidPaise: 0 });
    expect((await now()).status).toBe("waiting");
  });
  test("saying the same thing again keeps the agreement", async () => {
    await answerDay(db, o, (await log()).id, null);
    await log();
    expect((await now()).status).toBe("agreed");
  });
  test("the worker can accept the contractor's version; recordings stay only for what they said", async () => {
    const e = await log();
    await answerDay(db, o, e.id, facts({ paidPaise: 50_000 }));
    await acceptTheirs(db, job, "od", e.id);
    const d = await now();
    expect(d).toMatchObject({ status: "agreed", paidPaise: 50_000, edits: 1 });
    expect(Object.keys(d.sources)).toEqual(["day"]);
    expect(verifyChain(await readEvents(db, job)).ok).toBe(true);
  });
  test("the contractor can change their mind, and both answers are kept", async () => {
    const e = await log();
    await answerDay(db, o, e.id, facts({ day: "half" }));
    await answerDay(db, o, e.id, null);
    expect((await now()).status).toBe("agreed");
    expect((await readEvents(db, job)).filter((x) => x.body.type === "contractor_answered")).toHaveLength(2);
  });
  test("a repeated tap adds nothing", async () => {
    const e = await log();
    await Promise.all([1, 2, 3].map(() => answerDay(db, o, e.id, null)));
    expect(await readEvents(db, job)).toHaveLength(3);
  });
  test("an answer to an old version is refused, not applied to the new one", async () => {
    const e = await log();
    await log({ paidPaise: 0 });
    await expect(answerDay(db, o, e.id, null)).rejects.toBeInstanceOf(Outdated);
    await expect(acceptTheirs(db, job, "od", e.id)).rejects.toBeInstanceOf(Outdated);
  });
});

describe("private links", () => {
  test("the contractor receives no trace of the recordings", async () => {
    await log();
    const sent = JSON.stringify(forContractor(await readShared(db, o, "od")));
    expect(sent).not.toMatch(/clip|sources|sha256|confirmation/);
    expect(sent).toContain("ରମେଶ");
  });
  test("a link opens only its own kind of page, and only until it expires", async () => {
    const t = await createShare(db, job, "contractor", false, new Date("2026-12-01"));
    await expect(openShare(db, t, "case", new Date("2026-12-02"))).rejects.toBeInstanceOf(DeadLink);
    await expect(openShare(db, t, "contractor", new Date("2026-12-30T23:59:00Z"))).resolves.toMatchObject({ jobId: job });
    await expect(openShare(db, t, "contractor", new Date("2027-01-01"))).rejects.toBeInstanceOf(DeadLink);
    for (const bad of ["", "x", "a".repeat(32), "' or 1=1 --".padEnd(32, "x")]) await expect(openShare(db, bad, "contractor")).rejects.toBeInstanceOf(DeadLink);
  });
  test("the database never holds the link itself", async () => {
    const t = await createShare(db, job, "case", true);
    expect(JSON.stringify((await db.query("select * from share")).rows)).not.toContain(t);
  });
  test("a case file can play only recordings behind a day", async () => {
    await log();
    expect([...clipsInLedger(await readEvents(db, job))].sort()).toEqual(["clip-day", "clip-paid", "clip-yes"]);
  });
  test("days from another job can't be answered", async () => {
    const e = await log();
    await expect(answerDay(db, { ...o, jobId: randomUUID() }, e.id, null)).rejects.toThrow();
  });
});
