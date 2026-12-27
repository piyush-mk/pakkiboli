import { createHash } from "node:crypto";
import type { Balance, DayFacts, DayRecord, EventBody, JobTerms, Lang, LedgerEvent, Rate, Source, Standing } from "./types";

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
    const { date, day, overtimeHours, paidPaise, advancePaise, sources, paper } = e.body;
    byDate.set(date, {
      date, day, overtimeHours, paidPaise, advancePaise, sources, ...(paper ? { paper } : {}),
      eventId: e.id,
      edits: (byDate.get(date)?.edits ?? -1) + 1,
    });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export interface Statement { id: string; at: string; text: string; lang: Lang; source: Source }
/** What the worker said happened, in their own words. Removed ones stay in the ledger but are not shown. */
export function statements(events: LedgerEvent[]): Statement[] {
  const gone = new Set(events.flatMap((e) => (e.body.type === "statement_removed" ? [e.body.statementId] : [])));
  return events.flatMap((e) => (e.body.type === "statement" && !gone.has(e.id) ? [{ id: e.id, at: e.createdAt, text: e.body.text, lang: e.body.lang, source: e.body.source }] : []));
}

export const sameFacts = (a: DayFacts, b: DayFacts): boolean =>
  a.day === b.day && a.overtimeHours === b.overtimeHours && a.paidPaise === b.paidPaise && a.advancePaise === b.advancePaise;

/**
 * Where the two sides stand on one day. An answer only counts for the version it was given to:
 * if the worker changes the day afterwards, the contractor has to be asked again, unless the
 * worker changed it to exactly what the contractor said.
 */
export function standing(events: LedgerEvent[], d: CurrentDay): { status: Standing; theirs: DayFacts | null } {
  let answer: Extract<EventBody, { type: "contractor_answered" }> | undefined;
  for (const e of events) if (e.body.type === "contractor_answered" && e.body.date === d.date) answer = e.body;
  if (!answer) return { status: "waiting", theirs: null };
  if (answer.answer === "disputed" && answer.theirs) {
    if (sameFacts(answer.theirs, d)) return { status: "agreed", theirs: null };
    return answer.dayEventId === d.eventId ? { status: "disputed", theirs: answer.theirs } : { status: "waiting", theirs: null };
  }
  const seen = events.find((e) => e.id === answer.dayEventId)?.body;
  return { status: seen?.type === "day_logged" && sameFacts(seen, d) ? "agreed" : "waiting", theirs: null };
}

type Pay = Pick<JobTerms, "ratePaise" | "overtimePaisePerHour" | "rates" | "openingPaise">;

/** The agreed pay on a given day. */
export const rateOn = (date: string, t: Pay): Pick<Rate, "ratePaise" | "overtimePaisePerHour"> => t.rates?.findLast((r) => r.from <= date) ?? t;

export function dayEarnings(d: Pick<DayRecord, "date" | "day" | "overtimeHours">, t: Pay): number {
  const r = rateOn(d.date, t);
  const base = d.day === "full" ? r.ratePaise : d.day === "half" ? Math.round(r.ratePaise / 2) : 0;
  return base + Math.round(d.overtimeHours * (r.overtimePaisePerHour ?? 0));
}

export function balance(days: DayRecord[], terms: Pay): Balance {
  const b: Balance = { openingPaise: terms.openingPaise ?? 0, daysWorked: 0, earnedPaise: 0, paidPaise: 0, advancePaise: 0, duePaise: 0, unpricedOvertimeHours: 0 };
  for (const d of days) {
    b.daysWorked += d.day === "full" ? 1 : d.day === "half" ? 0.5 : 0;
    b.earnedPaise += dayEarnings(d, terms);
    b.paidPaise += d.paidPaise;
    b.advancePaise += d.advancePaise;
    if (rateOn(d.date, terms).overtimePaisePerHour === null) b.unpricedOvertimeHours += d.overtimeHours;
  }
  b.duePaise = b.openingPaise + b.earnedPaise - b.paidPaise - b.advancePaise;
  return b;
}

export type { EventBody };
