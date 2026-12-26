import { money } from "@/lib/format";
import type { Copy } from "@/lib/i18n";
import type { DayFacts } from "@/lib/types";

/** One day's facts in a sentence-like line: "Full day, 2 hours overtime, ₹400 received". */
export function factLine(f: DayFacts, c: Copy): string {
  return [
    c[f.day],
    f.overtimeHours ? `${c.overtime} ${f.overtimeHours} ${c.hours}` : "",
    f.paidPaise ? `${c.wages} ${money(f.paidPaise)}` : "",
    f.advancePaise ? `${c.advance} ${money(f.advancePaise)}` : "",
  ].filter(Boolean).join(", ");
}
