import { describe, expect, test } from "vitest";
import { readDate, readRows } from "@/lib/paper";

const T = "2026-12-26";
describe("dates as people write them", () => {
  test.each([
    ["3/12", null, "2026-12-03"], ["03-12-26", null, "2026-12-03"], ["3.12.2026", null, "2026-12-03"], ["3 Dec", null, "2026-12-03"], ["3 दिसंबर", null, "2026-12-03"], ["୩ ଡିସେମ୍ବର", null, "2026-12-03"], ["३/१२", null, "2026-12-03"],
    ["3", "December 2026", "2026-12-03"], ["3", "नवंबर", "2026-11-03"], ["3", null, "2026-12-03"], ["28/11", null, "2026-11-28"], ["30/12", null, "2025-12-30"], ["5/1", null, "2026-01-05"], ["12/12", null, "2026-12-12"], ["26/12/26", null, "2026-12-26"],
  ] as const)("%s (page says %s)", (w, h, want) => expect(readDate(w, h, T)).toBe(want));
  test.each(["31/11", "45/12", "", "Total", "3/12/2019", "27/12/2026", "0/12"])("%s is left for the worker to fill in", (w) => expect(readDate(w, null, T)).toBeNull());
});

describe("rows from a page", () => {
  const row = (o: object) => ({ date: "3/12", work: "full", overtime_hours: null, paid_rupees: null, advance_rupees: null, ...o });
  const page = (rows: object[], o: object = {}) => readRows({ is_work_record: true, month: null, rows, ...o }, T);
  test("work, money and overtime", () => {
    expect(page([row({ paid_rupees: 500, overtime_hours: 2 }), row({ date: "4/12", work: "absent", overtime_hours: 3 }), row({ date: "5/12", work: "not_written", advance_rupees: 1000 })])).toEqual([
      { date: "2026-12-03", day: "full", overtimeHours: 2, paidPaise: 50_000, advancePaise: 0 },
      { date: "2026-12-04", day: "none", overtimeHours: 0, paidPaise: 0, advancePaise: 0 },
      { date: "2026-12-05", day: "unsaid", overtimeHours: 0, paidPaise: 0, advancePaise: 100_000 },
    ]);
  });
  test("a repeated date is left empty, not overwritten", () => expect(page([row({}), row({ work: "half" })])!.map((d) => d.date)).toEqual(["2026-12-03", null]));
  test("lines with nothing on them are dropped", () => expect(page([row({ work: "not_written" }), row({ date: "Total", work: null })])).toBeNull());
  test("impossible amounts are not used", () => expect(page([row({ paid_rupees: -5, advance_rupees: 9e9 })])![0]).toMatchObject({ paidPaise: 0, advancePaise: 0 }));
  test("a page that isn't a work record, or nonsense, gives nothing", () => {
    expect(page([row({})], { is_work_record: false })).toBeNull();
    for (const bad of [null, "x", {}, { rows: "x" }, { rows: [null] }]) expect(readRows(bad, T)).toBeNull();
  });
  test("one unreadable field doesn't lose the page", () => expect(page([row({ paid_rupees: "five", work: "maybe", advance_rupees: 200 })])).toMatchObject([{ day: "unsaid", advancePaise: 20_000 }]));
});
