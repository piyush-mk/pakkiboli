import { randomUUID } from "node:crypto";
import { describe, expect, test } from "vitest";
import { mapSaid, openCrew, type CrewWorker, type Said } from "@/lib/crew";
import { indiaDate } from "@/lib/dates";
import { appendEvent, openLocal } from "@/lib/db";
import { createShare } from "@/lib/shares";
import type { EventBody } from "@/lib/types";

const worker = (token: string, today: Partial<NonNullable<CrewWorker["today"]>> | null = {}): CrewWorker => ({
  token, also: [], workerName: token, waiting: 1,
  today: today && { eventId: `e-${token}`, day: "full", overtimeHours: 2, paidPaise: 30_000, advancePaise: 0, status: "waiting", ...today },
});
const said = (s: Partial<Said> = {}): Said => ({ name_heard: "Suna", worker: 0, work: "not_said", paid_rupees: 0, advance_rupees: 0, overtime_hours: 0, ...s });
const crew = [worker("suna"), worker("raju", null)];

describe("what the contractor said", () => {
  test("indexes off the list are only listed as unmatched", () => {
    const r = mapSaid([-1, 2, 0.5].map((i) => said({ worker: i, work: "full", name_heard: `n${i}` })), crew, "x");
    expect(r.items).toEqual([]);
    expect(r.unmatched).toEqual(["n-1", "n2", "n0.5"]);
  });
  test("a worker is taken once", () => {
    const r = mapSaid([said({ work: "full" }), said({ work: "half", name_heard: "Sona" })], crew, "x");
    expect(r.items).toHaveLength(1);
    expect(r.items[0]!.theirs!.day).toBe("full");
    expect(r.unmatched).toEqual(["Sona"]);
  });
  test("an amount that was not spoken is dropped", () => {
    const r = mapSaid([said({ work: "full", paid_rupees: 500, advance_rupees: 200 })], crew, "Suna full day, advance 200");
    expect(r.items[0]!.theirs).toMatchObject({ paidPaise: 30_000, advancePaise: 20_000 });
  });
  test("what was not said stays as the worker wrote it", () => {
    const r = mapSaid([said({ paid_rupees: 300 })], crew, "Suna ko 300 diye");
    expect(r.items[0]).toMatchObject({ agree: true, theirs: { day: "full", overtimeHours: 2, paidPaise: 30_000, advancePaise: 0 } });
  });
  test("a difference is marked", () => {
    const r = mapSaid([said({ work: "half" })], crew, "Suna half day");
    expect(r.items[0]).toMatchObject({ agree: false, theirs: { day: "half", overtimeHours: 2, paidPaise: 30_000 } });
  });
  test("'did not come' has no overtime, and 'paid nothing' beats the worker's amount", () => {
    expect(mapSaid([said({ work: "none" })], crew, "x").items[0]!.theirs).toMatchObject({ day: "none", overtimeHours: 0 });
    expect(mapSaid([said({ paid_rupees: -1 })], crew, "x").items[0]).toMatchObject({ agree: false, theirs: { paidPaise: 0 } });
  });
  test("a name alone agrees to nothing", () => {
    const r = mapSaid([said({ paid_rupees: 900 })], crew, "Suna");
    expect(r).toMatchObject({ items: [], unmatched: ["Suna"] });
  });
  test("without today's record there is nothing to answer", () => {
    expect(mapSaid([said({ worker: 1, work: "full" })], crew, "x").items[0]).toMatchObject({ token: "raju", day: null, theirs: null, agree: false });
  });
});

test("only links that still open are listed, one row for each record", async () => {
  const db = await openLocal();
  const w = randomUUID();
  const job = randomUUID();
  await db.query("insert into worker(id, token_hash, lang, consent_at, name) values($1,$2,'od',now(),'ରମେଶ')", [w, randomUUID()]);
  await db.query("insert into job(id, worker_id) values($1,$2)", [job, w]);
  await db.tx((q) => appendEvent(q, job, { type: "job_created", contractorName: "ମହେଶ", contractorPhone: null, site: null, ratePaise: 60_000, overtimePaisePerHour: null } as EventBody));
  await db.tx((q) => appendEvent(q, job, { type: "day_logged", date: indiaDate(), day: "half", overtimeHours: 0, paidPaise: 0, advancePaise: 0, sources: {}, replaces: null, readBack: "", confirmation: { method: "tap", source: null, probability: null } }));
  const a = await createShare(db, job, "contractor", false);
  const b = await createShare(db, job, "contractor", false);
  const rows = await openCrew(db, [a, "a".repeat(32), await createShare(db, job, "case", false), b]);
  expect(rows).toMatchObject([{ token: a, also: [b], workerName: "ରମେଶ", waiting: 1, today: { day: "half", status: "waiting" } }]);
});
