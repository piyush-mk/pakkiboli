import { createHash, randomBytes, randomUUID } from "node:crypto";
import { indiaDate } from "./dates";
import { appendEvent, readEvents, type Db, type Queryable } from "./db";
import { terms } from "./engine";
import { balance, currentDays, dayEarnings, sameFacts, standing, statements, verifyChain, type CurrentDay, type Statement } from "./ledger";
import { shownNames } from "./names";
import { readBack } from "./phrases";
import type { Balance, DayFacts, JobTerms, Lang, LedgerEvent, Standing } from "./types";

export type ShareKind = "contractor" | "case";
const DAYS_VALID = 30;
const MAX_ANSWERS = 300;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export class DeadLink extends Error {}
export class Outdated extends Error {}

/** Only a hash of the link is stored, so reading the database doesn't let anyone open it. */
export async function createShare(q: Queryable, jobId: string, kind: ShareKind, withAudio: boolean, now = new Date()): Promise<string> {
  const token = randomBytes(24).toString("base64url");
  await q.query("insert into share(id, token_hash, job_id, kind, with_audio, created_at, expires_at) values($1,$2,$3,$4,$5,$6,$7)", [
    randomUUID(), hash(token), jobId, kind, withAudio, now.toISOString(), new Date(now.getTime() + DAYS_VALID * 86_400_000).toISOString(),
  ]);
  return token;
}

export interface Opened { shareId: string; jobId: string; workerName: string | null; workerLang: Lang; withAudio: boolean }

export async function openShare(q: Queryable, token: string, kind: ShareKind, now = new Date()): Promise<Opened> {
  if (!/^[\w-]{32}$/.test(token)) throw new DeadLink();
  const { rows } = await q.query<{ id: string; job_id: string; with_audio: boolean; expires_at: string | Date; name: string | null; lang: Lang }>(
    "select s.id, s.job_id, s.with_audio, s.expires_at, w.name, w.lang from share s join job j on j.id=s.job_id join worker w on w.id=j.worker_id where s.token_hash=$1 and s.kind=$2", [hash(token), kind]);
  const r = rows[0];
  if (!r || new Date(r.expires_at) <= now) throw new DeadLink();
  return { shareId: r.id, jobId: r.job_id, workerName: r.name, workerLang: r.lang, withAudio: r.with_audio };
}

export interface SharedDay extends CurrentDay { status: Standing; theirs: DayFacts | null; earnedPaise: number }
export interface Shared { workerName: string | null; job: JobTerms; days: SharedDay[]; balance: Balance; intact: boolean; lastHash: string; today: string; statements: Statement[] }

export function daysWithStanding(events: LedgerEvent[], job: JobTerms): SharedDay[] {
  return currentDays(events).map((d) => ({ ...d, ...standing(events, d), earnedPaise: dayEarnings(d, job) }));
}

export async function readShared(q: Queryable, o: Opened, lang: Lang): Promise<Shared> {
  const events = await readEvents(q, o.jobId);
  const job = terms(events);
  const days = daysWithStanding(events, job);
  return {
    workerName: o.workerName, days, balance: balance(days, job), intact: verifyChain(events).ok, lastHash: events.at(-1)!.hash, today: indiaDate(), statements: statements(events),
    job: { contractorPhone: job.contractorPhone, ratePaise: job.ratePaise, overtimePaisePerHour: job.overtimePaisePerHour, rates: job.rates, openingPaise: job.openingPaise, ...(await shownNames(q, o.jobId, lang, job)) },
  };
}

/** Records the contractor's answer to one exact version of a day. Saying "different" with the same facts counts as agreeing. */
export async function answerDay(db: Db, o: Opened, dayEventId: string, theirs: DayFacts | null, now = new Date()): Promise<void> {
  await db.tx(async (q) => {
    await q.query("select id from job where id=$1 for update", [o.jobId]);
    const events = await readEvents(q, o.jobId);
    const day = currentDays(events).find((d) => d.eventId === dayEventId);
    if (!day) throw new Outdated();
    if (events.filter((e) => e.body.type === "contractor_answered").length >= MAX_ANSWERS) throw new Outdated();
    const agreed = !theirs || sameFacts(theirs, day);
    const before = standing(events, day);
    if (agreed ? before.status === "agreed" : before.theirs && sameFacts(before.theirs, theirs!)) return; // Same answer again.
    await appendEvent(q, o.jobId, { type: "contractor_answered", date: day.date, dayEventId, shareId: o.shareId, answer: agreed ? "agreed" : "disputed", theirs: agreed ? null : theirs }, now);
  });
}

/** The worker takes the contractor's version. Both versions stay in the ledger. */
export async function acceptTheirs(db: Db, jobId: string, lang: Lang, dayEventId: string, now = new Date()): Promise<void> {
  await db.tx(async (q) => {
    await q.query("select id from job where id=$1 for update", [jobId]);
    const events = await readEvents(q, jobId);
    const day = currentDays(events).find((d) => d.eventId === dayEventId);
    const s = day && standing(events, day);
    if (!day || !s?.theirs) throw new Outdated();
    const t = s.theirs;
    const said = readBack([{ date: day.date, ...t, unclearRupees: null, sources: {} }], indiaDate(now), lang, true);
    // Recordings are kept only for the facts the worker did say.
    const sources = {
      ...(t.day === day.day && day.sources.day ? { day: day.sources.day } : {}),
      ...(t.overtimeHours && t.overtimeHours === day.overtimeHours && day.sources.overtime ? { overtime: day.sources.overtime } : {}),
      ...(t.paidPaise && t.paidPaise === day.paidPaise && day.sources.paid ? { paid: day.sources.paid } : {}),
      ...(t.advancePaise && t.advancePaise === day.advancePaise && day.sources.advance ? { advance: day.sources.advance } : {}),
    };
    await appendEvent(q, jobId, { type: "day_logged", date: day.date, ...t, sources, replaces: day.eventId, readBack: said, confirmation: { method: "tap", source: null, probability: null } }, now);
  });
}

/** Recordings a case file may play: only those behind a day in the ledger. */
export function clipsInLedger(events: LedgerEvent[]): Set<string> {
  const ids = new Set<string>();
  for (const s of statements(events)) ids.add(s.source.clipId);
  for (const { body: b } of events) {
    if (b.type !== "day_logged") continue;
    for (const s of Object.values(b.sources)) if (s) ids.add(s.clipId);
    if (b.confirmation.source) ids.add(b.confirmation.source.clipId);
  }
  return ids;
}

/** Removes everything the contractor shouldn't receive, including where the voice clips are. */
export function forContractor(s: Shared) {
  return { workerName: s.workerName, contractorName: s.job.contractorName, today: s.today, days: s.days.map(({ eventId, date, day, overtimeHours, paidPaise, advancePaise, status, theirs, paper }) => ({ eventId, date, day, overtimeHours, paidPaise, advancePaise, status, theirs, paper: !!paper })) };
}
export type ContractorView = ReturnType<typeof forContractor>;
