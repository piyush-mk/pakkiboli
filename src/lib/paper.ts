import { z } from "zod";
import { addDays, formatDate } from "./dates";
import { PHRASES } from "./phrases";
import { LANGS, type DayType, type Lang } from "./types";
import { numbersIn } from "./understand";

export const OLDEST_DAYS = 400;
export const MAX_ROWS = 62;

const num = (description: string) => ({ type: "number", description });
/** What Document AI is asked to find on a page of a worker's notebook. */
export const PAGE_SCHEMA = {
  type: "object",
  properties: {
    is_work_record: { type: "boolean", description: "True only if the page is a record of days worked or wages, not a shopping list or anything else" },
    month: { type: "string", description: "Month and year written on the page, if any" },
    rows: {
      type: "array", description: "One item per written line of the register, in order",
      items: {
        type: "object",
        properties: {
          date: { type: "string", description: "The date exactly as written, such as 3/12 or 3 Dec" },
          work: { type: "string", enum: ["full", "half", "absent", "not_written"], description: "full = full day, P, present, a tick, पूरा, ପୂରା. half = half day, आधा, ଅଧା, 1/2. absent = A, absent, holiday, छुट्टी, ଛୁଟି, a cross" },
          overtime_hours: num("Extra hours written for that day"), paid_rupees: num("Wages received that day"), advance_rupees: num("Advance taken that day"),
        },
      },
    },
  },
};

const n = z.number().nullish().catch(null);
const Page = z.object({
  is_work_record: z.boolean().nullish().catch(null),
  month: z.string().nullish().catch(null),
  rows: z.array(z.object({ date: z.string().nullish().catch(null), work: z.enum(["full", "half", "absent", "not_written"]).nullish().catch(null), overtime_hours: n, paid_rupees: n, advance_rupees: n })).nullish().catch(null),
});

export interface PaperDay { date: string | null; day: DayType; overtimeHours: number; paidPaise: number; advancePaise: number }

/** Some languages put the year before the month, so the number is dropped wherever it is. */
const nameOf = (date: string, l: Lang) => formatDate(date, "month", PHRASES[l].locale).split(/\s+/).filter((x) => !/\p{Nd}/u.test(x))[0]!.toLowerCase().replace(/,$/, "");

/** 1 to 12, from a month's name in any of the app's languages. */
function monthNamed(text: string): number | null {
  const t = text.toLowerCase();
  for (let m = 1; m <= 12; m++) {
    const first = `2026-${String(m).padStart(2, "0")}-01`;
    if (LANGS.some((l) => t.includes(nameOf(first, l)))) return m;
    if (new RegExp(`\\b${formatDate(first, "month", "en-IN").slice(0, 3)}`, "i").test(t)) return m;
  }
  return null;
}

/** Reads dates the way people write them: day first, often with no year. Null if it can't be sure. */
export function readDate(written: string, heading: string | null, today: string): string | null {
  const parts = numbersIn(written.replace(/[/.\-]/g, " "));
  const day = parts[0];
  if (!day || !Number.isInteger(day) || day > 31) return null;
  const month = monthNamed(written) ?? (parts.length > 1 ? parts[1]! : (heading && (monthNamed(heading) ?? numbersIn(heading.replace(/[/.\-]/g, " ")).find((x) => x <= 12))) || Number(today.slice(5, 7)));
  // A year on the line, or in the heading. If one is written, it is never replaced by a guess.
  const yearIn = (xs: number[]) => xs.find((y) => y > 31) ?? null;
  const short = parts.length > 2 ? parts[2]! : null;
  const written4 = yearIn(parts.slice(1)) ?? short ?? (heading ? yearIn(numbersIn(heading)) : null);
  const year = written4 === null ? null : written4 < 100 ? 2000 + written4 : written4;
  const make = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const real = (d: string) => { const t = new Date(`${d}T00:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d && d <= today && d >= addDays(today, -OLDEST_DAYS); };
  const thisYear = Number(today.slice(0, 4));
  const tries = year ? [make(year, month)] : [make(thisYear, month), make(thisYear - 1, month)];
  return tries.find(real) ?? null;
}

/** Turns what was read into days to check. Nothing here is saved until the worker looks at it. */
export function readRows(result: unknown, today: string): PaperDay[] | null {
  const p = Page.safeParse(result);
  if (!p.success || p.data.is_work_record === false) return null;
  const seen = new Set<string>();
  const rupees = (x?: number | null) => (x && x > 0 && x <= 100_000 ? Math.round(x * 100) : 0);
  const out = (p.data.rows ?? []).flatMap((r): PaperDay[] => {
    const paidPaise = rupees(r.paid_rupees);
    const advancePaise = rupees(r.advance_rupees);
    const day: DayType | null = r.work === "full" || r.work === "half" ? r.work : r.work === "absent" ? "none" : paidPaise || advancePaise ? "unsaid" : null;
    if (!day) return [];
    let date = r.date ? readDate(r.date, p.data.month ?? null, today) : null;
    if (date && seen.has(date)) date = null; // Two lines can't be the same day, so the worker chooses.
    if (date) seen.add(date);
    const overtimeHours = day === "full" || day === "half" ? Math.min(12, Math.round(Math.max(0, r.overtime_hours ?? 0) * 2) / 2) : 0;
    return [{ date, day, overtimeHours, paidPaise, advancePaise }];
  }).slice(0, MAX_ROWS);
  return out.length ? out : null;
}
