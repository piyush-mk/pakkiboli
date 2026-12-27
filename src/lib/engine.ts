import { createHash, randomUUID } from "node:crypto";
import { indiaDate, loggableDates } from "./dates";
import { appendEvent, readEvents, type Db, type Queryable } from "./db";
import { balance, currentDays, dayEarnings, type CurrentDay } from "./ledger";
import { dayName, PHRASES, readBack, rupees, sayBalance, sayUnpaid } from "./phrases";
import { unpaidDays } from "./pay";
import { transcribe } from "./sarvam";
import type { Confirmation, DraftEntry, JobTerms, Lang, LedgerEvent, Rate } from "./types";
import { readAnswer, readTopUp, toDraft, understand } from "./understand";
import { hasSpeech, wavDurationMs } from "./wav";

/** What the engine needs from the outside, so tests can replace it. */
export interface Services {
  transcribe: typeof transcribe;
  understand: typeof understand;
  readAnswer: typeof readAnswer;
  readTopUp: typeof readTopUp;
  now: () => Date;
}
export const live: Services = { transcribe, understand, readAnswer, readTopUp, now: () => new Date() };

export interface Worker { id: string; lang: Lang; jobId: string }

export interface DraftState {
  stage: "asking" | "confirming";
  entries: DraftEntry[];
  said: string;
  replacing: boolean;
  /** Set while asking if new money is on top of what is already written, or the total. */
  topUp?: { date: string; field: MoneyField; old: number; now: number } | null;
}
type MoneyField = "paidPaise" | "advancePaise";
export interface Draft extends DraftState { id: string }

export interface TurnResult {
  outcome: "ask" | "confirm" | "saved" | "dropped" | "balance";
  heard: string | null;
  say: string;
  draft: Draft | null;
}

export const YES_THRESHOLD = 0.85;
/** Lower than a yes, because the result is still read back before anything is saved. */
const TOP_UP_THRESHOLD = 0.6;
const DRAFT_TTL_MS = 30 * 60_000;

export async function loadDraft(q: Queryable, jobId: string, now: Date): Promise<Draft | null> {
  const { rows } = await q.query<{ id: string; state: string; updated_at: string | Date }>("select id, state, updated_at from draft where job_id=$1", [jobId]);
  const r = rows[0];
  if (!r || now.getTime() - new Date(r.updated_at).getTime() > DRAFT_TTL_MS) return null;
  return { id: r.id, ...(JSON.parse(r.state) as DraftState) };
}

async function saveDraft(q: Queryable, jobId: string, s: DraftState, now: Date): Promise<Draft> {
  const id = randomUUID();
  await q.query(
    "insert into draft(job_id, id, state, updated_at) values($1,$2,$3,$4) on conflict(job_id) do update set id=$2, state=$3, updated_at=$4",
    [jobId, id, JSON.stringify(s), now.toISOString()],
  );
  return { id, ...s };
}

/** Earlier than any day in a record. */
export const START = "0000-01-01";

export function terms(events: LedgerEvent[]): JobTerms {
  const b = events[0]?.body;
  if (b?.type !== "job_created") throw new Error("job has no terms");
  const { ratePaise, overtimePaisePerHour } = b;
  let rates: Rate[] = [{ from: START, ratePaise, overtimePaisePerHour }];
  let openingPaise = 0;
  for (const { body: e } of events) {
    // A new rate replaces whatever was set for that day and after it.
    if (e.type === "pay_changed") rates = [...rates.filter((r) => r.from < e.from), { from: e.from, ratePaise: e.ratePaise, overtimePaisePerHour: e.overtimePaisePerHour }];
    if (e.type === "old_dues") openingPaise = e.paise;
  }
  const last = rates.at(-1)!;
  return { contractorName: b.contractorName, contractorPhone: b.contractorPhone, site: b.site, ratePaise: last.ratePaise, overtimePaisePerHour: last.overtimePaisePerHour, rates, openingPaise };
}

/** Fills in what's already on record for a day, so a later "got 200 more details" call doesn't erase the morning's note. */
export function mergeWithRecord(e: DraftEntry, old: CurrentDay | undefined): DraftEntry {
  if (!old) return e;
  const day = e.day ?? old.day;
  return {
    ...e,
    day,
    overtimeHours: e.overtimeHours ?? (day === "none" || day === "unsaid" ? null : old.overtimeHours || null),
    paidPaise: e.paidPaise ?? (old.paidPaise || null),
    advancePaise: e.advancePaise ?? (old.advancePaise || null),
    sources: { ...old.sources, ...e.sources },
  };
}

/** Works out the next thing to say: ask for what's missing, or read the note back. */
export function nextStep(raw: DraftEntry[], days: CurrentDay[], today: string, lang: Lang, job: JobTerms, before: DraftEntry[] = []): DraftState {
  const p = PHRASES[lang];
  let topUp: DraftState["topUp"] = null;
  // A day already in the draft was merged on an earlier turn. Merging again would undo "no, I wasn't paid".
  const entries = raw.map((e) => (before.some((b) => b.date === e.date) ? { ...e } : mergeWithRecord(e, days.find((d) => d.date === e.date))));
  for (const e of entries) {
    const old = days.find((d) => d.date === e.date);
    const settled = settleShare(e, entries, days, job);
    for (const field of ["paidPaise", "advancePaise"] as const) {
      const said = field === "paidPaise" && settled === "day" ? e.paidPaise : raw.find((r) => r.date === e.date)?.[field];
      const had = old?.[field];
      if (!said || !had || settled === "due" || before.find((b) => b.date === e.date)?.[field]) continue;
      // A second payment on the same day must not quietly replace the first.
      if (e.adds === "more") e[field] = had + said;
      else if (e.adds !== "total") topUp ??= { date: e.date, field, old: had, now: said };
    }
  }
  const replacing = entries.some((e) => days.some((d) => d.date === e.date));
  const unclear = entries.find((e) => e.unclearRupees);
  if (unclear) return { stage: "asking", entries, replacing, said: p.askKind(rupees(unclear.unclearRupees! * 100)) };
  // Money alone is worth writing down. Overtime or "half my pay" still needs to know about the work.
  for (const e of entries) if (e.day === null && (e.paidPaise || e.advancePaise) && !e.paidShare && !e.overtimeHours) e.day = "unsaid";
  const missing = entries.find((e) => e.day === null || (e.day === "unsaid" && (e.paidShare || e.overtimeHours)));
  if (missing) return { stage: "asking", entries, replacing, said: p.askDay(dayName(missing.date, today, lang)) };
  if (topUp) return { stage: "asking", entries, replacing, topUp, said: p.askMore(rupees(topUp.old), rupees(topUp.now)) };
  if (entries.some((e) => e.paidShare)) return { stage: "asking", entries, replacing, said: p.askAmount };
  return { stage: "confirming", entries, replacing, said: readBack(entries, today, lang, replacing) };
}

/**
 * Turns "half my pay" or "all of it" into rupees, using the agreed rate and the ledger.
 * Leaves the entry alone if the day isn't known yet, or if there is nothing to work it out from.
 */
function settleShare(e: DraftEntry, entries: DraftEntry[], days: CurrentDay[], job: JobTerms): "day" | "due" | null {
  if (!e.paidShare || e.paidShare === "not_said" || e.day === null || e.day === "unsaid") return null;
  const facts = (x: DraftEntry) => ({ date: x.date, day: x.day ?? "none", overtimeHours: x.overtimeHours ?? 0, paidPaise: x.paidPaise ?? 0, advancePaise: x.advancePaise ?? 0, sources: {} });
  const ofDay = e.paidShare === "day_pay" || e.paidShare === "half_day_pay";
  const had = days.find((d) => d.date === e.date)?.paidPaise ?? 0;
  const whole = ofDay
    ? dayEarnings(facts(e), job)
    : balance([...days.filter((d) => !entries.some((x) => x.date === d.date)), ...entries.map((x) => (x === e ? { ...facts(e), paidPaise: had } : facts(x)))], job).duePaise;
  const paise = e.paidShare === "half_day_pay" || e.paidShare === "half_due" ? Math.round(whole / 2) : whole;
  if (paise <= 0) return null;
  e.paidPaise = ofDay ? paise : had + paise;
  e.paidShare = null;
  return ofDay ? "day" : "due";
}

/** After writing money alone for today, ask about the work. */
export const saySaved = (entries: DraftEntry[], today: string, lang: Lang): string =>
  entries.some((e) => e.date === today && e.day === "unsaid") ? `${PHRASES[lang].saved} ${PHRASES[lang].askDay(PHRASES[lang].today)}` : PHRASES[lang].saved;

export class DraftGone extends Error {}

/** Writes the note to the ledger. The draft is removed in the same transaction, so a double tap can't save twice. */
export async function commit(db: Db, jobId: string, draftId: string, confirmation: Confirmation, now: Date): Promise<void> {
  await db.tx(async (q) => {
    await q.query("select id from job where id=$1 for update", [jobId]);
    const draft = await loadDraft(q, jobId, now);
    if (!draft || draft.id !== draftId || draft.stage !== "confirming") throw new DraftGone();
    const days = currentDays(await readEvents(q, jobId));
    for (const e of draft.entries) {
      await appendEvent(q, jobId, {
        type: "day_logged",
        date: e.date,
        day: e.day ?? "none",
        overtimeHours: e.overtimeHours ?? 0,
        paidPaise: e.paidPaise ?? 0,
        advancePaise: e.advancePaise ?? 0,
        sources: e.sources,
        replaces: days.find((d) => d.date === e.date)?.eventId ?? null,
        readBack: draft.said,
        confirmation,
      }, now);
    }
    await q.query("delete from draft where job_id=$1", [jobId]);
  });
}

export async function drop(db: Db, jobId: string, draftId: string): Promise<void> {
  await db.query("delete from draft where job_id=$1 and id=$2", [jobId, draftId]);
}

export async function takeTurn(db: Db, worker: Worker, wav: Buffer, opts: { date?: string } = {}, s: Services = live): Promise<TurnResult> {
  const now = s.now();
  const today = indiaDate(now);
  const p = PHRASES[worker.lang];
  const durationMs = wavDurationMs(wav);
  if (!hasSpeech(wav)) return { outcome: "ask", heard: null, say: p.notHeard, draft: await loadDraft(db, worker.jobId, now) };
  const clip = { id: randomUUID(), sha256: createHash("sha256").update(wav).digest("hex") };
  const events = await readEvents(db, worker.jobId);
  const job = terms(events);

  const t = await s.transcribe(wav, worker.lang, [job.contractorName, job.site ?? ""]);
  await db.query("insert into clip(id, worker_id, sha256, bytes, duration_ms, transcript, created_at) values($1,$2,$3,$4,$5,$6,$7)", [
    clip.id, worker.id, clip.sha256, wav, durationMs, t.text, now.toISOString(),
  ]);
  const draft = await loadDraft(db, worker.jobId, now);
  const reply = (outcome: TurnResult["outcome"], say: string, d: Draft | null): TurnResult => ({ outcome, heard: t.text || null, say, draft: d });
  if (!t.text) return reply("ask", p.notHeard, draft);

  if (draft?.stage === "confirming") {
    const a = await s.readAnswer(draft.said, t.text);
    if (a.answer === "yes" && a.p >= YES_THRESHOLD) {
      await commit(db, worker.jobId, draft.id, { method: "voice", probability: a.p, source: { clipId: clip.id, sha256: clip.sha256, start: null, end: null } }, now);
      return reply("saved", saySaved(draft.entries, today, worker.lang), null);
    }
    if (a.answer === "no") return reply("ask", p.askChange, await saveDraft(db, worker.jobId, { ...draft, stage: "asking", said: p.askChange }, now));
    if (a.answer !== "change") return reply("confirm", p.yesOrNo, draft);
  }

  if (draft?.stage === "asking" && draft.topUp) {
    const { date, field, old, now: added } = draft.topUp;
    const a = await s.readTopUp(draft.said, t.text);
    if (a.answer !== "unclear" && a.p >= TOP_UP_THRESHOLD) {
      const fixed = draft.entries.map((e) => (e.date === date ? { ...e, [field]: a.answer === "more" ? old + added : added, adds: "total" as const } : e));
      const next = await saveDraft(db, worker.jobId, nextStep(fixed, currentDays(events), today, worker.lang, job, draft.entries), now);
      return reply(next.stage === "confirming" ? "confirm" : "ask", next.said, next);
    }
  }

  const days = currentDays(events);
  const usable = opts.date && loggableDates(today).includes(opts.date) ? opts.date : today;
  const u = await s.understand(t.text, today, draft?.entries.at(-1)?.date ?? usable, draft?.entries ?? null, draft?.said ?? (days.find((d) => d.date === today)?.day === "unsaid" ? p.askDay(p.today) : null));
  if (u.intent === "balance") return reply("balance", sayBalance(balance(days, job), worker.lang), draft);
  if (u.intent === "unpaid") {
    const paid = days.map((d) => ({ ...d, earnedPaise: dayEarnings(d, job) }));
    return reply("balance", sayUnpaid(unpaidDays(paid, job.openingPaise), today, worker.lang), draft);
  }
  const entries = u.intent === "log" ? toDraft(u, t, clip, draft?.entries ?? null) : [];
  if (!entries.length) return reply(draft?.stage === "confirming" ? "confirm" : "ask", draft ? draft.said : p.example, draft);
  const next = await saveDraft(db, worker.jobId, nextStep(entries, days, today, worker.lang, job, draft?.entries), now);
  return reply(next.stage === "confirming" ? "confirm" : "ask", next.said, next);
}
