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
const said = (s: Partial<Said> = {}): Said => ({ name_heard: "Suna", work_words: "", money_words: "", worker: 0, work: "not_said", paid_rupees: 0, advance_rupees: 0, overtime_hours: 0, ...s });
const crew = [worker("suna"), worker("raju", null)];
const full = { work: "full" as const, work_words: "full day" };
const half = { work: "half" as const, work_words: "half day" };

describe("what the contractor said", () => {
  test("indexes off the list are only listed as unmatched", () => {
    const r = mapSaid([-1, 2, 0.5].map((i) => said({ worker: i, ...full, name_heard: `n${i}` })), crew, "n-1 n2 n0.5 full day");
    expect(r.items).toEqual([]);
    expect(r.unmatched).toEqual(["n-1", "n2", "n0.5"]);
  });
  test("a worker is taken once", () => {
    const r = mapSaid([said(full), said({ ...half, name_heard: "Sona" })], crew, "Suna full day, Sona half day");
    expect(r.items).toHaveLength(1);
    expect(r.items[0]!.theirs!.day).toBe("full");
    expect(r.unmatched).toEqual(["Sona"]);
  });
  test("an amount that was not spoken is dropped", () => {
    const r = mapSaid([said({ ...full, paid_rupees: 500, advance_rupees: 200 })], crew, "Suna full day, advance 200");
    expect(r.items[0]!.theirs).toMatchObject({ paidPaise: 30_000, advancePaise: 20_000 });
  });
  test("what was not said stays as the worker wrote it", () => {
    const r = mapSaid([said({ paid_rupees: 300 })], crew, "Suna ko 300 diye");
    expect(r.items[0]).toMatchObject({ agree: true, theirs: { day: "full", overtimeHours: 2, paidPaise: 30_000, advancePaise: 0 } });
  });
  test("a difference is marked", () => {
    const r = mapSaid([said(half)], crew, "Suna half day");
    expect(r.items[0]).toMatchObject({ agree: false, theirs: { day: "half", overtimeHours: 2, paidPaise: 30_000 } });
  });
  test("'did not come' has no overtime, and 'paid nothing' beats the worker's amount", () => {
    expect(mapSaid([said({ work: "none", work_words: "did not come" })], crew, "Suna did not come").items[0]!.theirs).toMatchObject({ day: "none", overtimeHours: 0 });
    expect(mapSaid([said({ paid_rupees: -1 })], crew, "Suna").items[0]).toMatchObject({ agree: false, theirs: { paidPaise: 0 } });
  });
  test.each(["उसको कोई पैसा नहीं दिया", "no money given"])("'%s' is a refusal even if the model returns 0", (money_words) => {
    const heard = `सुरेश Suna ने पूरा दिन काम किया, ${money_words}`;
    const r = mapSaid([said({ name_heard: "Suna", work: "full", work_words: "पूरा दिन", money_words })], crew, heard);
    expect(r.items[0]).toMatchObject({ agree: false, theirs: { paidPaise: 0 } });
  });
  test("a bare name agrees to nothing, whatever the model fills in", () => {
    for (const work_words of ["", "Suna", "पूरा दिन"]) {
      const r = mapSaid([said({ work: "full", work_words })], crew, "Suna");
      expect(r.items).toEqual([]);
      expect(r.unmatched).toEqual(["Suna"]);
    }
  });
  test("a listed name written in the worker's script still counts when spoken in another", () => {
    const odia = [worker("ରମେଶ ସାହୁ")];
    const r = mapSaid([said({ name_heard: "ରମେଶ ସାହୁ", work: "full", work_words: "पूरा दिन" })], odia, "रमेश ने पूरा दिन काम किया", "hi");
    expect(r.items).toHaveLength(1);
  });
  test("a name swapped for a listed one is reported with its words, not applied", () => {
    const r = mapSaid([said({ name_heard: "Suna", worker: 0, work: "half", work_words: "half day" })], crew, "Bikash half day");
    expect(r.items).toEqual([]);
    expect(r.unmatched).toEqual(["half day"]);
  });
  test("people nobody named are left out entirely", () => {
    const r = mapSaid([said(full), said({ worker: 1, name_heard: "Meena Behera" }), said({ worker: -1, name_heard: "Suresh" })], crew, "Suna full day");
    expect(r.items).toHaveLength(1);
    expect(r.unmatched).toEqual([]);
  });
});
