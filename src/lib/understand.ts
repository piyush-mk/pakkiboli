import { z } from "zod";
import { addDays, loggableDates, weekday } from "./dates";
import { chatJson, choose, type Transcript } from "./sarvam";
import type { DraftEntry, Source } from "./types";
import { NO_WORD } from "./words";

const WHEN = ["today", "yesterday", "day_before_yesterday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
const DAY = ["full", "half", "none", "not_said"] as const;
/** What happened to an amount. Only the first group counts as money in the worker's hand. */
const FATE = ["got_as_wages", "got_as_advance", "got_but_kind_not_clear", "promised_or_still_due", "refused_or_denied", "given_to_someone_else", "daily_rate", "corrected_away"] as const;

const Reply = z.object({
  meaning: z.string(),
  intent: z.enum(["log", "balance", "other"]),
  days: z.array(z.object({ when: z.enum(WHEN), words: z.string(), work: z.enum(DAY), overtime_hours: z.number(), overtime_words: z.string() })),
  amounts: z.array(z.object({ when: z.enum(WHEN), words: z.string(), rupees: z.number(), what_happened: z.enum(FATE) })),
});
type Raw = z.infer<typeof Reply>;

export interface Understood {
  intent: "log" | "balance" | "other";
  entries: {
    date: string;
    day: (typeof DAY)[number];
    day_words: string;
    overtime_hours: number;
    overtime_words: string;
    money: { rupees: number; kind: "wages" | "advance" | "not_clear"; words: string }[];
  }[];
}

const str = { type: "string" };
const obj = (properties: Record<string, object>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const SCHEMA = obj({
  meaning: str,
  intent: { type: "string", enum: ["log", "balance", "other"] },
  days: { type: "array", items: obj({ when: { type: "string", enum: WHEN }, words: str, work: { type: "string", enum: DAY }, overtime_hours: { type: "number" }, overtime_words: str }) },
  amounts: { type: "array", items: obj({ when: { type: "string", enum: WHEN }, words: str, rupees: { type: "number" }, what_happened: { type: "string", enum: FATE } }) },
});

const SYSTEM = `You help daily-wage workers in India keep a record of days worked and money received. They speak Hindi, Odia, Bengali, Telugu, Marathi or English, often mixed, with fillers, half sentences and corrections. The text comes from speech recognition and may have small mistakes.

Fill the JSON in this order.

meaning: one short English sentence saying exactly what the worker said, including anything they did NOT get.

intent:
- "log": anything about working, not working, being sick or on leave, or money. "Didn't go today" is "log".
- "balance": they ask how much is due, how many days they worked, or for their account.
- "other": greetings, talking to someone else, background talk, nothing about work or money.

days: only days the worker talks about, one item each. Never add a day they did not talk about.
- when: "today" unless they name another day, or default_when says otherwise. Hindi and Marathi "kal/kaal", Odia "kali/gatakali", Bengali "kal/gotokal", Telugu "ninna" mean "yesterday" when the work is already done. "Kal dega", "କାଲି ଦେବି" is a promise for tomorrow and does NOT make the day yesterday.
- work: "full" = they worked and did not say it was cut short. "half" = half day, only till noon, only morning or only afternoon, or sent home early. "none" = did not go, sick, holiday, or went and got no work. "not_said" = they only talked about money and said nothing about working.
- overtime_hours: extra hours beyond the normal day, else 0.
- words: the exact words, copied from the text, that say whether or how much they worked, such as "aadha din kaam hua". Not just the name of the day.
- overtime_words: the exact words about extra hours, or "".

amounts: every rupee amount mentioned, one item each, then say what happened to it.
- got_as_wages: the worker received it as pay. Use this whenever they got money and did not use a word for advance.
- got_as_advance: the worker received it as advance, peshgi, uchal, kharchi, udhaar, ଆଡଭାନ୍ସ, ଅଗ୍ରୀମ.
- got_but_kind_not_clear: received, and the worker was asked wages or advance but still did not say. If they simply say they got money, use got_as_wages.
- promised_or_still_due: someone said they will pay it later, or it is unpaid.
- refused_or_denied: the worker says they did not get it.
- given_to_someone_else: another person received it.
- daily_rate: it is their rate, not a payment.
- corrected_away: they said it by mistake and replaced it.
- rupees as a number: dhai sau / ଅଢ଼େଇ ଶହ / আড়াইশো / अडीचशे = 250, dedh sau / ଦେଢ଼ଶହ / দেড়শো / दीडशे = 150, sadhe teen sau = 350, paune do sau = 175, sava sau = 125, dedh hazaar = 1500, dhai hazaar = 2500.

If current_note is given, the worker is replying about it. Return the complete note after their reply: keep each day and amount they did not change, change what they changed, and mark amounts they deny as refused_or_denied. If they say they were not paid at all, mark every wage amount refused_or_denied.

Examples
"kaam hua poora, chaar sau bola tha, diya nahi abhi tak" -> days [today full], amounts [400 promised_or_still_due]
"aath sau mila" -> days [today not_said], amounts [800 got_as_wages]
"gaya tha lekin baarah baje chhod diya, teen sau pakda diya" -> days [today half], amounts [300 got_as_wages]
"parso gaya, kal nahi gaya, aaj aadha" -> days [day_before_yesterday full, yesterday none, today half], amounts []
"do sau, arre nahi, chaar sau diya" -> amounts [200 corrected_away, 400 got_as_wages]
"kal bhi gaya aaj bhi gaya, kal ka chhe sau mila" -> days [yesterday full, today full], amounts [600 yesterday got_as_wages]
"tabiyat theek nahi thi, ghar pe tha" -> intent log, days [today none], amounts []
"saat sau roz ka hai, paanch sau diya, Raju ko poora diya" -> days [today full], amounts [700 daily_rate, 500 got_as_wages]`;

const REAL_WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
export function dateFor(when: (typeof WHEN)[number], today: string): string {
  if (when === "today") return today;
  if (when === "yesterday") return addDays(today, -1);
  if (when === "day_before_yesterday") return addDays(today, -2);
  return loggableDates(today).find((d) => REAL_WEEKDAYS[new Date(`${d}T00:00:00Z`).getUTCDay()] === when) ?? today;
}
function whenFor(date: string, today: string): (typeof WHEN)[number] {
  const ago = loggableDates(today).indexOf(date);
  return ago === 0 ? "today" : ago === 1 ? "yesterday" : ago === 2 ? "day_before_yesterday" : (REAL_WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()] as (typeof WHEN)[number]);
}

/** Weekday names as speech recognition writes them. The model sometimes picks the wrong date for these. */
const WEEKDAY_WORDS: [RegExp, (typeof WHEN)[number]][] = [
  [/सोमवार|ସୋମବାର|সোমবার|సోమవారం|\bmonday\b/iu, "monday"],
  [/मंगलवार|मंगळवार|ମଙ୍ଗଳବାର|মঙ্গলবার|మంగళవారం|\btuesday\b/iu, "tuesday"],
  [/बुधवार|ବୁଧବାର|বুধবার|బుధవారం|\bwednesday\b/iu, "wednesday"],
  [/गुरुवार|गुरूवार|बृहस्पतिवार|ଗୁରୁବାର|বৃহস্পতিবার|గురువారం|\bthursday\b/iu, "thursday"],
  [/शुक्रवार|ଶୁକ୍ରବାର|শুক্রবার|శుక్రవారం|\bfriday\b/iu, "friday"],
  [/शनिवार|ଶନିବାର|শনিবার|శనివారం|\bsaturday\b/iu, "saturday"],
  [/रविवार|इतवार|ରବିବାର|রবিবার|ఆదివారం|\bsunday\b/iu, "sunday"],
];

/** If exactly one weekday was spoken and only one day is being described, trust the word over the model. */
export function fixWeekday(raw: Raw, text: string): Raw {
  const spoken = WEEKDAY_WORDS.filter(([re]) => re.test(text)).map(([, d]) => d);
  const used = new Set([...raw.days, ...raw.amounts].map((x) => x.when));
  const wrong = [...used][0];
  if (spoken.length !== 1 || used.size !== 1 || !wrong || !REAL_WEEKDAYS.includes(wrong)) return raw;
  const when = spoken[0]!;
  return { ...raw, days: raw.days.map((d) => ({ ...d, when })), amounts: raw.amounts.map((a) => ({ ...a, when })) };
}

const OVERTIME_WORD = /ओवर\s?टाइम|ओव्हर\s?टाइम|ओटी|ଓଭର\s?ଟାଇମ|ওভার\s?টাইম|ఓవర్\u200c?\s?టైమ్|over\s?time|\bot\b/iu;
const HOURS = /(\d+(?:\.\d+)?)\s*(?:घंट|घण्ट|तास|ଘଣ୍ଟା|ঘণ্টা|ఘంట|గంట|hours?|hrs?|ghant)/iu;

/** The model sometimes hears overtime but leaves the hours at 0. If the hours were spoken, use them. */
export function fixOvertime(raw: Raw, text: string): Raw {
  const h = HOURS.exec(text);
  const target = raw.days.filter((d) => d.work === "full" || d.work === "half");
  if (!h || !OVERTIME_WORD.test(text) || target.length !== 1 || raw.days.some((d) => d.overtime_hours > 0)) return raw;
  return { ...raw, days: raw.days.map((d) => (d === target[0] ? { ...d, overtime_hours: Number(h[1]), overtime_words: h[0] } : d)) };
}

const KIND = { got_as_wages: "wages", got_as_advance: "advance", got_but_kind_not_clear: "not_clear" } as const;

/** Code, not the model, decides which amounts count as received. */
export function resolve(raw: Raw, today: string, draft: DraftEntry[] | null = null): Understood {
  const entries = new Map<string, Understood["entries"][number]>();
  const at = (date: string) => {
    const e = entries.get(date) ?? { date, day: "not_said" as const, day_words: "", overtime_hours: 0, overtime_words: "", money: [] };
    entries.set(date, e);
    return e;
  };
  for (const d of raw.days) {
    const e = at(dateFor(d.when, today));
    // "Got five hundred today" says nothing about working, whatever the model infers.
    const onlyMoney = clean(d.words) !== "" && raw.amounts.some((a) => clean(d.words) === clean(a.words) || clean(a.words).includes(clean(d.words)));
    if (d.work !== "not_said" && !onlyMoney) Object.assign(e, { day: d.work, day_words: d.words });
    if (d.overtime_hours > 0) Object.assign(e, { overtime_hours: d.overtime_hours, overtime_words: d.overtime_words });
  }
  for (const a of raw.amounts) {
    const kind = KIND[a.what_happened as keyof typeof KIND];
    if (kind) at(dateFor(a.when, today)).money.push({ rupees: a.rupees, kind, words: a.words });
  }
  // Facts from earlier in the conversation stay unless this reply replaced or denied them.
  for (const old of draft ?? []) {
    const e = at(old.date);
    if (e.day === "not_said" && old.day) e.day = old.day;
    if (!e.overtime_hours && old.overtimeHours && e.day !== "none" && !raw.days.some((d) => dateFor(d.when, today) === old.date && d.words)) e.overtime_hours = old.overtimeHours;
    const said = raw.amounts.filter((a) => dateFor(a.when, today) === old.date);
    const denied = said.some((a) => a.what_happened === "refused_or_denied" || a.what_happened === "corrected_away");
    const settled = e.money.some((m) => m.kind !== "not_clear");
    const keep = (kind: "wages" | "advance" | "not_clear", rupees: number | null) => {
      if (!rupees || denied || said.some((a) => a.rupees === rupees) || e.money.some((m) => m.kind === kind)) return;
      if (kind === "not_clear" && settled) return;
      e.money.push({ rupees, kind, words: "" });
    };
    keep("wages", old.paidPaise && old.paidPaise / 100);
    keep("advance", old.advancePaise && old.advancePaise / 100);
    keep("not_clear", old.unclearRupees);
  }
  // A day with nothing said about it is not an entry.
  const kept = [...entries.values()].filter((e) => e.day !== "not_said" || e.overtime_hours > 0 || e.money.length);
  return { intent: raw.intent === "other" && kept.length ? "log" : raw.intent, entries: kept };
}

const forModel = (draft: DraftEntry[], today: string) => ({
  days: draft.map((e) => ({ when: whenFor(e.date, today), work: e.day ?? "not_said", overtime_hours: e.overtimeHours ?? 0 })),
  amounts: draft.flatMap((e) => {
    const when = whenFor(e.date, today);
    return [
      ...(e.paidPaise ? [{ when, rupees: e.paidPaise / 100, what_happened: "got_as_wages" }] : []),
      ...(e.advancePaise ? [{ when, rupees: e.advancePaise / 100, what_happened: "got_as_advance" }] : []),
      ...(e.unclearRupees ? [{ when, rupees: e.unclearRupees, what_happened: "got_but_kind_not_clear" }] : []),
    ];
  }),
});

export async function understand(text: string, today: string, defaultDate: string, draft: DraftEntry[] | null, lastSaid: string | null): Promise<Understood> {
  const user = JSON.stringify({
    today_is: weekday(today),
    default_when: whenFor(defaultDate, today),
    ...(draft?.length ? { current_note: forModel(draft, today) } : {}),
    ...(lastSaid ? { we_just_asked: lastSaid } : {}),
    worker_said: text,
  });
  const raw = await chatJson(SYSTEM, user, "work_note", SCHEMA, (x) => {
    const r = Reply.parse(x);
    if (!r.meaning.trim() || (r.intent === "log" && !r.days.length && !r.amounts.length)) throw new Error("empty reply");
    return r;
  });
  return resolve(fixOvertime(fixWeekday(raw, text), text), today, draft);
}

function clean(s: string) { return s.normalize("NFC").toLowerCase().replace(/[\p{P}\p{S}\s]+/gu, ""); }

/** Finds when some words were spoken. Null if they aren't in the recording. */
export function locate(words: string, t: Transcript): { start: number; end: number } | null {
  const want = clean(words);
  if (!want) return null;
  let joined = "";
  const spans = t.words.map((w) => {
    const from = joined.length;
    joined += clean(w.text);
    return { from, to: joined.length, w };
  });
  const at = joined.indexOf(want);
  if (at < 0) return null;
  const hit = spans.filter((s) => s.to > at && s.from < at + want.length);
  const first = hit[0];
  const last = hit.at(-1);
  return first && last ? { start: first.w.start, end: last.w.end } : null;
}

const MAX_RUPEES = 100_000;
const MAX_OVERTIME = 12;

/** Turns the model's reply into draft entries, tying each new value to the audio it came from. */
export function toDraft(u: Understood, t: Transcript, clip: { id: string; sha256: string }, before: DraftEntry[] | null): DraftEntry[] {
  const byDate = new Map<string, DraftEntry>();
  const src = (words: string): Source => {
    const at = locate(words, t);
    return { clipId: clip.id, sha256: clip.sha256, start: at?.start ?? null, end: at?.end ?? null };
  };
  for (const e of u.entries) {
    const old = before?.find((b) => b.date === e.date);
    const d: DraftEntry = byDate.get(e.date) ?? {
      date: e.date, day: null, overtimeHours: null, paidPaise: null, advancePaise: null, unclearRupees: null, sources: {},
    };
    if (e.day !== "not_said") {
      d.day = e.day;
      d.sources.day = old && old.day === e.day && old.sources.day ? old.sources.day : src(e.day_words);
    }
    if (e.overtime_hours > 0 && e.overtime_hours <= MAX_OVERTIME) {
      d.overtimeHours = Math.round(e.overtime_hours * 2) / 2;
      d.sources.overtime = old && old.overtimeHours === d.overtimeHours && old.sources.overtime ? old.sources.overtime : src(e.overtime_words);
    }
    for (const m of e.money) {
      if (!(m.rupees > 0) || m.rupees > MAX_RUPEES) continue;
      const paise = Math.round(m.rupees * 100);
      if (m.kind === "wages") {
        d.paidPaise = (d.paidPaise ?? 0) + paise;
        d.sources.paid = old && old.paidPaise === d.paidPaise && old.sources.paid ? old.sources.paid : src(m.words);
      } else if (m.kind === "advance") {
        d.advancePaise = (d.advancePaise ?? 0) + paise;
        d.sources.advance = old && old.advancePaise === d.advancePaise && old.sources.advance ? old.sources.advance : src(m.words);
      } else {
        d.unclearRupees = (d.unclearRupees ?? 0) + m.rupees;
      }
    }
    byDate.set(e.date, d);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export type Answer = "yes" | "no" | "change" | "unclear";

/** Is the worker agreeing to exactly what was read out? */
export async function readAnswer(asked: string, said: string): Promise<{ answer: Answer; p: number }> {
  const r = await choose<Answer>({ read_out_to_worker: asked, worker_replied: said }, "A daily-wage worker heard a note about their work and pay and was asked if it is right. What does their reply mean?", {
    yes: "They agree the whole note is right, such as haan, sahi hai, theek hai, likh do, ହଁ, ଠିକ୍ ଅଛି, হ্যাঁ, అవును, हो, बरोबर. Nothing needs changing.",
    no: "They say it is wrong or should not be written, without saying what the right details are.",
    change: "They give a different or extra day, amount, hours or type of payment, even if they also say yes.",
    unclear: "Silence, noise, a question, talking to someone else, asking to repeat, \"haan bolo\", \"haan?\" or \"hello\" as in \"go on, I am listening\", or anything that is not clearly one of the others.",
  });
  // "না ভুল" (no, wrong) once scored 0.89 as a yes. A spoken no always wins, and we ask again.
  if (r.choice === "yes" && NO_WORD.test(said)) return { answer: "unclear", p: 1 };
  return { answer: r.choice, p: r.p };
}
