import { addDays } from "./dates";
import type { DayRecord } from "./types";

export type PaidDay = Pick<DayRecord, "date" | "day" | "overtimeHours" | "paidPaise" | "advancePaise"> & { earnedPaise: number };
export interface Unpaid { date: string; earnedPaise: number; leftPaise: number }

/** Counts all money received against the oldest day first, and returns the days it doesn't fully cover. */
export function unpaidDays(days: PaidDay[]): Unpaid[] {
  let pool = days.reduce((n, d) => n + d.paidPaise + d.advancePaise, 0);
  const out: Unpaid[] = [];
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    const covered = Math.min(pool, d.earnedPaise);
    pool -= covered;
    if (covered < d.earnedPaise) out.push({ date: d.date, earnedPaise: d.earnedPaise, leftPaise: d.earnedPaise - covered });
  }
  return out;
}

export interface Week { from: string; to: string; daysWorked: number; earnedPaise: number; gotPaise: number }

/** Totals for each week with something written in it, Monday to Sunday, newest first. */
export function byWeek(days: PaidDay[]): Week[] {
  const weeks = new Map<string, Week>();
  for (const d of days) {
    const from = addDays(d.date, -((new Date(`${d.date}T00:00:00Z`).getUTCDay() + 6) % 7));
    const w = weeks.get(from) ?? { from, to: addDays(from, 6), daysWorked: 0, earnedPaise: 0, gotPaise: 0 };
    w.daysWorked += d.day === "full" ? 1 : d.day === "half" ? 0.5 : 0;
    w.earnedPaise += d.earnedPaise;
    w.gotPaise += d.paidPaise + d.advancePaise;
    weeks.set(from, w);
  }
  return [...weeks.values()].sort((a, b) => b.from.localeCompare(a.from));
}

export function lastPayment(days: PaidDay[]): { date: string; paise: number } | null {
  const d = days.filter((x) => x.paidPaise + x.advancePaise > 0).sort((a, b) => b.date.localeCompare(a.date))[0];
  return d ? { date: d.date, paise: d.paidPaise + d.advancePaise } : null;
}
