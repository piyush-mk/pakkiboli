import type { DraftEntry } from "../src/lib/types";
import type { Day } from "./cases";

export async function pool<T, R>(items: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = []; let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]!, k); } }));
  return out;
}
export const show = (x: Day[]) => x.map((d) => `${d.d.slice(8)}:${d.day}${d.ot ? ` ot${d.ot}` : ""}${d.wages ? ` w${d.wages}` : ""}${d.adv ? ` a${d.adv}` : ""}${d.unclear ? ` ?${d.unclear}` : ""}`).join(" | ");
export const asDays = (ds: DraftEntry[]): Day[] => ds.map((e) => ({ d: e.date, day: e.day === null || e.day === "unsaid" ? "not_said" : e.day, ot: e.overtimeHours ?? undefined, wages: e.paidPaise ? e.paidPaise / 100 : undefined, adv: e.advancePaise ? e.advancePaise / 100 : undefined, unclear: e.unclearRupees ?? undefined }));
