import { createHash, randomUUID } from "node:crypto";
import { indiaDate, loggableDates } from "./dates";
import { appendEvent, readEvents, type Db, type Queryable } from "./db";
import { balance, currentDays, type CurrentDay } from "./ledger";
import { dayName, PHRASES, readBack, rupees, sayBalance } from "./phrases";
import { transcribe } from "./sarvam";
import type { Confirmation, DraftEntry, JobTerms, Lang, LedgerEvent } from "./types";
import { readAnswer, toDraft, understand } from "./understand";
import { hasSpeech, wavDurationMs } from "./wav";

/** What the engine needs from the outside, so tests can replace it. */
export interface Services {
  transcribe: typeof transcribe;
  understand: typeof understand;
  readAnswer: typeof readAnswer;
  now: () => Date;
}
export const live: Services = { transcribe, understand, readAnswer, now: () => new Date() };

export interface Worker { id: string; lang: Lang; jobId: string }

export interface DraftState {
  stage: "asking" | "confirming";
  entries: DraftEntry[];
  said: string;
  replacing: boolean;
}
export interface Draft extends DraftState { id: string }

export interface TurnResult {
  outcome: "ask" | "confirm" | "saved" | "dropped" | "balance";
  heard: string | null;
  say: string;
  draft: Draft | null;
}

export const YES_THRESHOLD = 0.85;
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

export function terms(events: LedgerEvent[]): JobTerms {
  const b = events[0]?.body;
  if (b?.type !== "job_created") throw new Error("job has no terms");
  return b;
}

/** Fills in what's already on record for a day, so a later "got 200 more details" call doesn't erase the morning's note. */
export function mergeWithRecord(e: DraftEntry, old: CurrentDay | undefined): DraftEntry {
  if (!old) return e;
  const day = e.day ?? old.day;
  return {
    ...e,
    day,
    overtimeHours: e.overtimeHours ?? (day === "none" ? null : old.overtimeHours || null),
    paidPaise: e.paidPaise ?? (old.paidPaise || null),
    advancePaise: e.advancePaise ?? (old.advancePaise || null),
    sources: { ...old.sources, ...e.sources },
  };
}

/** Works out the next thing to say: ask for what's missing, or read the note back. */
export function nextStep(raw: DraftEntry[], days: CurrentDay[], today: string, lang: Lang, before: DraftEntry[] = []): DraftState {
  const p = PHRASES[lang];
  // A day already in the draft was merged on an earlier turn. Merging again would undo "no, I wasn't paid".
  const entries = raw.map((e) => (before.some((b) => b.date === e.date) ? e : mergeWithRecord(e, days.find((d) => d.date === e.date))));
  const replacing = entries.some((e) => days.some((d) => d.date === e.date));
  const unclear = entries.find((e) => e.unclearRupees);
  if (unclear) return { stage: "asking", entries, replacing, said: p.askKind(rupees(unclear.unclearRupees! * 100)) };
  const missing = entries.find((e) => e.day === null);
  if (missing) return { stage: "asking", entries, replacing, said: p.askDay(dayName(missing.date, today, lang)) };
  return { stage: "confirming", entries, replacing, said: readBack(entries, today, lang, replacing) };
}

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
      return reply("saved", p.saved, null);
    }
    if (a.answer === "no") return reply("ask", p.askChange, await saveDraft(db, worker.jobId, { ...draft, stage: "asking", said: p.askChange }, now));
    if (a.answer !== "change") return reply("confirm", p.yesOrNo, draft);
  }

  const usable = opts.date && loggableDates(today).includes(opts.date) ? opts.date : today;
  const u = await s.understand(t.text, today, draft?.entries.at(-1)?.date ?? usable, draft?.entries ?? null, draft?.said ?? null);
  const days = currentDays(events);
  if (u.intent === "balance") return reply("balance", sayBalance(balance(days, job), worker.lang), draft);
  const entries = u.intent === "log" ? toDraft(u, t, clip, draft?.entries ?? null) : [];
  if (!entries.length) return reply(draft?.stage === "confirming" ? "confirm" : "ask", draft ? draft.said : p.example, draft);
  const next = await saveDraft(db, worker.jobId, nextStep(entries, days, today, worker.lang, draft?.entries), now);
  return reply(next.stage === "confirming" ? "confirm" : "ask", next.said, next);
}
