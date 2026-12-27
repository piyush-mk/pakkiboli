import { describe, expect, test } from "vitest";
import { byWeek, lastPayment, unpaidDays } from "@/lib/pay";

const d = (date: string, earned: number, got = 0, day: "full" | "half" | "none" = "full") => ({ date, day, overtimeHours: 0, earnedPaise: earned * 100, paidPaise: got * 100, advancePaise: 0 });

describe("which days are paid", () => {
  test("money covers the oldest day first, whenever it came", () => {
    expect(unpaidDays([d("2026-12-24", 600, 800), d("2026-12-23", 600), d("2026-12-25", 600)])).toEqual([
      { date: "2026-12-24", earnedPaise: 60_000, leftPaise: 40_000 },
      { date: "2026-12-25", earnedPaise: 60_000, leftPaise: 60_000 },
    ]);
  });
  test("days off and overpaid accounts leave nothing unpaid", () => {
    expect(unpaidDays([d("2026-12-24", 0, 0, "none"), d("2026-12-25", 600, 900)])).toEqual([]);
  });
});

test("weeks run Monday to Sunday, newest first, across a new year", () => {
  expect(byWeek([d("2026-12-27", 600), d("2026-12-28", 300, 100, "half"), d("2027-01-01", 600)])).toEqual([
    { from: "2026-12-28", to: "2027-01-03", daysWorked: 1.5, earnedPaise: 90_000, gotPaise: 10_000 },
    { from: "2026-12-21", to: "2026-12-27", daysWorked: 1, earnedPaise: 60_000, gotPaise: 0 },
  ]);
});
test("last payment", () => {
  expect(lastPayment([d("2026-12-24", 600, 100), d("2026-12-25", 600)])).toEqual({ date: "2026-12-24", paise: 10_000 });
  expect(lastPayment([])).toBeNull();
});
