/** The contractor's view of every worker who sent this phone a link, and attendance said by voice. */
import { z } from "zod";
import { indiaDate } from "./dates";
import { readEvents, type Queryable } from "./db";
import { sameFacts } from "./ledger";
import { quickName } from "./names";
import { DeadLink, daysWithStanding, openShare } from "./shares";
import { terms } from "./engine";
import { numbersIn } from "./understand";
import { NOT } from "./words";

const clean = (s: string) => s.normalize("NFC").toLowerCase().replace(/[\p{P}\p{S}\s]+/gu, "");
import type { DayFacts, Lang, Standing } from "./types";

export const MAX_CREW = 30;

export interface CrewDay extends DayFacts { eventId: string; status: Standing }
export interface CrewWorker {
  token: string;
  /** Other links on this phone that open the same record. */
  also: string[];
  workerName: string | null;
  waiting: number;
  today: CrewDay | null;
}

/** Links that no longer open are left out. */
export async function openCrew(q: Queryable, tokens: string[], now = new Date()): Promise<CrewWorker[]> {
  const byJob = new Map<string, CrewWorker>();
  for (const token of new Set(tokens.slice(0, MAX_CREW))) {
    let o;
    try {
      o = await openShare(q, token, "contractor", now);
    } catch (e) {
      if (e instanceof DeadLink) continue;
      throw e;
    }
    const same = byJob.get(o.jobId);
    if (same) { same.also.push(token); continue; }
    const events = await readEvents(q, o.jobId);
    const days = daysWithStanding(events, terms(events));
    const d = days.find((x) => x.date === indiaDate(now));
    byJob.set(o.jobId, {
      token,
      also: [],
      workerName: o.workerName,
      waiting: days.filter((x) => x.status === "waiting").length,
      today: d ? { eventId: d.eventId, day: d.day, overtimeHours: d.overtimeHours, paidPaise: d.paidPaise, advancePaise: d.advancePaise, status: d.status } : null,
    });
  }
  return [...byJob.values()];
}

const WORK = ["full", "half", "none", "not_said"] as const;

export const SaidReply = z.object({
  meaning: z.string().trim().min(1),
  workers: z.array(z.object({ name_heard: z.string(), work_words: z.string(), money_words: z.string(), worker: z.number(), work: z.enum(WORK), paid_rupees: z.number(), advance_rupees: z.number(), overtime_hours: z.number() })),
});
export type Said = z.infer<typeof SaidReply>["workers"][number];

const num = { type: "number" };
const obj = (properties: Record<string, object>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
export const SAID_SCHEMA = obj({
  meaning: { type: "string" },
  workers: { type: "array", items: obj({ name_heard: { type: "string" }, work_words: { type: "string" }, money_words: { type: "string" }, worker: { type: "integer" }, work: { type: "string", enum: WORK }, paid_rupees: num, advance_rupees: num, overtime_hours: num }) },
});

export const SAID_SYSTEM = `A labour contractor in India says which of their daily-wage workers worked today and what money they gave. They speak Hindi, Odia, Bengali, Telugu, Marathi, Tamil, Kannada, Malayalam, Gujarati, Punjabi or English, often mixed. The text comes from speech recognition and may have small mistakes.

meaning: one short English sentence saying exactly what the contractor said.

workers: one item for each person the contractor talks about. Never add a person they did not mention.
- name_heard: the name exactly as it appears in what was said.
- work_words: the exact words, copied from what was said, about whether or how much this person worked. "" if nothing was said about their work. The name alone is not about work.
- money_words: the exact words, copied from what was said, about money for this person, including "did not give". "" if nothing was said about money.
- worker: the index of that person in the given list of workers, allowing for script and spelling differences. -1 if they are not on the list, or if you cannot tell which one is meant.
- work: "full" = full day. "half" = half day. "none" = did not come or got no work. "not_said" = nothing was said about their work.
- paid_rupees: wages given to them today. advance_rupees: advance given to them today. Money only promised or still due is not given. 0 if nothing was said about it. -1 if they say clearly that none was given.
- overtime_hours: extra hours beyond the normal day. 0 if nothing was said about it. -1 if they say clearly there was none.`;

export const saidInput = (names: (string | null)[], lang: Lang, heard: string) =>
  JSON.stringify({ workers: names.map((n, index) => ({ index, name: n ?? "", ...(n && quickName(n, lang) !== n ? { also_written: quickName(n, lang) } : {}) })), contractor_said: heard });

export interface SaidItem {
  token: string;
  workerName: string | null;
  /** What the worker wrote for today. Without it there is nothing to answer. */
  day: CrewDay | null;
  theirs: DayFacts | null;
  agree: boolean;
}
export interface SaidResult { heard: string; items: SaidItem[]; unmatched: string[] }

/** The model only proposes. Which worker, and which amounts, are decided here. */
export function mapSaid(said: Said[], crew: CrewWorker[], heard: string, lang: Lang = "hi"): SaidResult {
  const all = clean(heard);
  /** Words the model says it copied count only if they really were said. */
  const quoted = (words: string) => (clean(words) && all.includes(clean(words)) ? words : "");
  const spoken = new Set(numbersIn(heard));
  // Null: nothing was said. -1: they said there was none. An amount that wasn't spoken is dropped.
  const paise = (rupees: number) => (rupees === -1 ? 0 : rupees > 0 && rupees <= 100_000 && spoken.has(rupees) ? Math.round(rupees * 100) : null);
  const used = new Set<number>();
  const items: SaidItem[] = [];
  const unmatched: string[] = [];
  for (const s of said) {
    // The model sometimes lists everyone it was given. Someone whose name wasn't said is left out altogether.
    // It may write a listed name in the worker's script, so that name is also looked for in the speaker's script.
    const listed = (Number.isInteger(s.worker) ? crew[s.worker]?.workerName : null) ?? "";
    const forms = [s.name_heard, listed, listed && quickName(listed, lang)].join(" ");
    if (!forms.split(/\s+/).some((x) => clean(x).length > 1 && all.includes(clean(x)))) {
      // It may also swap an unknown name for a listed one. What was said about them is still shown as unmatched.
      const about = (quoted(s.work_words) || quoted(s.money_words)).slice(0, 64);
      if (about) unmatched.push(about);
      continue;
    }
    const w = Number.isInteger(s.worker) ? crew[s.worker] : undefined;
    const money = quoted(s.money_words);
    const workWords = quoted(s.work_words);
    // "Didn't give him any money" must never leave the worker's own figure standing as agreed.
    const refused = !!money && NOT.test(money) && !numbersIn(money).length;
    const work = workWords && clean(workWords) !== clean(s.name_heard) ? s.work : "not_said";
    const paid = refused ? 0 : paise(s.paid_rupees);
    const advance = paise(s.advance_rupees);
    const overtime = s.overtime_hours === -1 ? 0 : s.overtime_hours > 0 ? Math.min(12, Math.round(s.overtime_hours * 2) / 2) : null;
    // A name with nothing about it must not turn into agreeing with the worker.
    if (!w || used.has(s.worker) || (work === "not_said" && paid === null && advance === null && overtime === null)) {
      if (s.name_heard.trim()) unmatched.push(s.name_heard.trim().slice(0, 64));
      continue;
    }
    used.add(s.worker);
    let theirs: DayFacts | null = null;
    if (w.today) {
      const d = w.today;
      const day = work === "not_said" ? d.day : work;
      theirs = { day, overtimeHours: day === "none" ? 0 : overtime ?? d.overtimeHours, paidPaise: paid ?? d.paidPaise, advancePaise: advance ?? d.advancePaise };
    }
    items.push({ token: w.token, workerName: w.workerName, day: w.today, theirs, agree: !!theirs && sameFacts(theirs, w.today!) });
  }
  return { heard, items, unmatched };
}
