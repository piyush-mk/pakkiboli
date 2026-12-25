import { createHash } from "node:crypto";
import type { Balance, DayRecord, EventBody, JobTerms, LedgerEvent } from "./types";

export const GENESIS = "0".repeat(64);

/** JSON with sorted keys, so the same content always gives the same hash. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

export function hashEvent(e: Omit<LedgerEvent, "hash">): string {
  return createHash("sha256")
    .update(canonical({ id: e.id, seq: e.seq, createdAt: e.createdAt, body: e.body, prevHash: e.prevHash }))
    .digest("hex");
}

export type ChainCheck = { ok: true; count: number } | { ok: false; brokenAt: number };

export function verifyChain(events: LedgerEvent[]): ChainCheck {
  let prev = GENESIS;
  for (const [i, e] of events.entries()) {
    if (e.seq !== i + 1 || e.prevHash !== prev || hashEvent(e) !== e.hash) return { ok: false, brokenAt: i + 1 };
    prev = e.hash;
  }
  return { ok: true, count: events.length };
}

export interface CurrentDay extends DayRecord {
  eventId: string;
  edits: number;
}

/** The latest version of each day. Earlier versions stay in the ledger. */
export function currentDays(events: LedgerEvent[]): CurrentDay[] {
  const byDate = new Map<string, CurrentDay>();
  for (const e of events) {
    if (e.body.type !== "day_logged") continue;
    const { date, day, overtimeHours, paidPaise, advancePaise, sources } = e.body;
    byDate.set(date, {
      date, day, overtimeHours, paidPaise, advancePaise, sources,
      eventId: e.id,
      edits: (byDate.get(date)?.edits ?? -1) + 1,
    });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function dayEarnings(d: Pick<DayRecord, "day" | "overtimeHours">, t: Pick<JobTerms, "ratePaise" | "overtimePaisePerHour">): number {
  const base = d.day === "full" ? t.ratePaise : d.day === "half" ? Math.round(t.ratePaise / 2) : 0;
  return base + Math.round(d.overtimeHours * (t.overtimePaisePerHour ?? 0));
}

export function balance(days: DayRecord[], terms: Pick<JobTerms, "ratePaise" | "overtimePaisePerHour">): Balance {
  const b: Balance = { daysWorked: 0, earnedPaise: 0, paidPaise: 0, advancePaise: 0, duePaise: 0, unpricedOvertimeHours: 0 };
  for (const d of days) {
    b.daysWorked += d.day === "full" ? 1 : d.day === "half" ? 0.5 : 0;
    b.earnedPaise += dayEarnings(d, terms);
    b.paidPaise += d.paidPaise;
    b.advancePaise += d.advancePaise;
    if (terms.overtimePaisePerHour === null) b.unpricedOvertimeHours += d.overtimeHours;
  }
  b.duePaise = b.earnedPaise - b.paidPaise - b.advancePaise;
  return b;
}

export type { EventBody };
