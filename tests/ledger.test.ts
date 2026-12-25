import { randomUUID } from "node:crypto";
import { describe, expect, test } from "vitest";
import { addDays, indiaDate, loggableDates } from "@/lib/dates";
import { appendEvent, openLocal, readEvents } from "@/lib/db";
import { balance, canonical, currentDays, GENESIS, hashEvent, verifyChain } from "@/lib/ledger";
import type { DayRecord, EventBody, LedgerEvent } from "@/lib/types";

const T = "2026-12-25";
const day = (date: string, day: DayRecord["day"], o: Partial<DayRecord> = {}): DayRecord => ({ date, day, overtimeHours: 0, paidPaise: 0, advancePaise: 0, sources: {}, ...o });
const chain = (bodies: EventBody[]): LedgerEvent[] => {
  let prev = GENESIS;
  return bodies.map((body, i) => {
    const b = { id: `e${i}`, seq: i + 1, createdAt: `2026-12-25T00:00:0${i}Z`, body, prevHash: prev };
    prev = hashEvent(b);
    return { ...b, hash: prev };
  });
};
const logged = (d: DayRecord, replaces: string | null = null): EventBody => ({ type: "day_logged", replaces, readBack: "", confirmation: { method: "tap", source: null, probability: null }, ...d });

describe("dates", () => {
  test("uses India's day, not the server's", () => {
    expect(indiaDate(new Date("2026-12-24T18:29:59Z"))).toBe("2026-12-24");
    expect(indiaDate(new Date("2026-12-24T18:30:00Z"))).toBe("2026-12-25");
  });
  test("crosses month and year ends", () => {
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(loggableDates("2027-01-02")).toHaveLength(7);
  });
});

describe("money", () => {
  const terms = { ratePaise: 60_000, overtimePaisePerHour: 7_500 };
  test("full, half, none and overtime", () => {
    const b = balance([day("a", "full", { overtimeHours: 2 }), day("b", "half"), day("c", "none")], terms);
    expect(b).toMatchObject({ daysWorked: 1.5, earnedPaise: 60_000 + 15_000 + 30_000, duePaise: 105_000 });
  });
  test("advances and wages both reduce what is due, and it can go below zero", () => {
    expect(balance([day("a", "full", { paidPaise: 20_000, advancePaise: 50_000 })], terms).duePaise).toBe(-10_000);
  });
  test("odd rates stay in whole paise", () => {
    expect(balance([day("a", "half"), day("b", "half")], { ratePaise: 55_501, overtimePaisePerHour: null }).earnedPaise).toBe(55_502);
  });
  test("overtime with no agreed rate is reported, not hidden", () => {
    expect(balance([day("a", "full", { overtimeHours: 3 })], { ratePaise: 1, overtimePaisePerHour: null })).toMatchObject({ earnedPaise: 1, unpricedOvertimeHours: 3 });
  });
});

describe("ledger", () => {
  const events = chain([logged(day("2026-12-24", "full")), logged(day(T, "half")), logged(day("2026-12-24", "half", { paidPaise: 100 }), "e0")]);
  test("key order does not change the hash", () => expect(canonical({ b: 1, a: [{ d: 1, c: null }] })).toBe('{"a":[{"c":null,"d":1}],"b":1}'));
  test("an untouched chain passes", () => expect(verifyChain(events)).toEqual({ ok: true, count: 3 }));
  test("a changed amount, a removed event and a reorder are all caught", () => {
    const edited = structuredClone(events);
    (edited[1]!.body as DayRecord).paidPaise = 999;
    expect(verifyChain(edited)).toEqual({ ok: false, brokenAt: 2 });
    expect(verifyChain([events[0]!, events[2]!])).toEqual({ ok: false, brokenAt: 2 });
    expect(verifyChain([events[1]!, events[0]!, events[2]!])).toEqual({ ok: false, brokenAt: 1 });
  });
  test("the latest version of a day counts, once", () => {
    const d = currentDays(events);
    expect(d.map((x) => [x.date, x.day, x.edits])).toEqual([["2026-12-24", "half", 1], [T, "half", 0]]);
  });
});

describe("database", () => {
  test("keeps the chain valid across writes and refuses edits and deletes", async () => {
    const db = await openLocal();
    const [worker, job] = [randomUUID(), randomUUID()];
    await db.query("insert into worker(id, token_hash, lang, consent_at) values($1,'t','od',now())", [worker]);
    await db.query("insert into job(id, worker_id) values($1,$2)", [job, worker]);
    await Promise.all([day(T, "full"), day("2026-12-24", "half")].map((d) => db.tx((q) => appendEvent(q, job, logged(d)))));
    expect(verifyChain(await readEvents(db, job))).toEqual({ ok: true, count: 2 });
    await expect(db.query("update event set body='{}'")).rejects.toThrow(/cannot be changed/);
    await expect(db.query("delete from event")).rejects.toThrow(/cannot be changed/);
  });
});
