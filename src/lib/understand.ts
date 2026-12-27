import { z } from "zod";
import { addDays, loggableDates, weekday } from "./dates";
import { chatJson, choose, type Transcript } from "./sarvam";
import type { DraftEntry, PayShare, Source } from "./types";
import { ADVANCE_WORD, DAY_WORD, HOURS, MONEY_WORD, NO_WORD, NOT, NUMBER_WORD, OTHER_DAY, OVERTIME_WORD, RUPEE_WORD, WEEKDAY_WORDS, WHICH_DAY } from "./words";

const WHEN = ["today", "yesterday", "day_before_yesterday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
const DAY = ["full", "half", "none", "not_said"] as const;
/** What happened to an amount. Only the first group counts as money in the worker's hand. */
const FATE = ["got_as_wages", "got_as_advance", "got_but_kind_not_clear", "promised_or_still_due", "refused_or_denied", "given_to_someone_else", "daily_rate", "corrected_away"] as const;
/** How the size of a payment was described. */
const SIZE = ["rupees_said", "full_day_pay", "half_day_pay", "everything_due", "half_of_everything_due", "amount_not_said"] as const;
const ADDS = ["not_said", "more_on_top", "total_or_instead"] as const;

const Reply = z.object({
  meaning: z.string(),
  intent: z.enum(["log", "balance", "unpaid", "other"]),
  days: z.array(z.object({ when: z.enum(WHEN), words: z.string(), work: z.enum(DAY), overtime_hours: z.number(), overtime_words: z.string() })),
  amounts: z.array(z.object({ when: z.enum(WHEN), words: z.string(), rupees: z.number(), what_happened: z.enum(FATE), size: z.enum(SIZE).default("rupees_said"), adds: z.enum(ADDS).default("not_said") })),
});
type Raw = z.infer<typeof Reply>;

export interface Understood {
  intent: "log" | "balance" | "unpaid" | "other";
  entries: {
    date: string;
    day: (typeof DAY)[number];
    day_words: string;
    overtime_hours: number;
    overtime_words: string;
    money: { rupees: number; kind: "wages" | "advance" | "not_clear"; words: string; share?: PayShare; adds?: "more" | "total" }[];
  }[];
}

const str = { type: "string" };
const obj = (properties: Record<string, object>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const SCHEMA = obj({
  meaning: str,
  intent: { type: "string", enum: ["log", "balance", "unpaid", "other"] },
  days: { type: "array", items: obj({ when: { type: "string", enum: WHEN }, words: str, work: { type: "string", enum: DAY }, overtime_hours: { type: "number" }, overtime_words: str }) },
  amounts: { type: "array", items: obj({ when: { type: "string", enum: WHEN }, words: str, rupees: { type: "number" }, what_happened: { type: "string", enum: FATE }, size: { type: "string", enum: SIZE }, adds: { type: "string", enum: ADDS } }) },
});

const SYSTEM = `You help daily-wage workers in India keep a record of days worked and money received. They speak Hindi, Odia, Bengali, Telugu, Marathi, Tamil, Kannada, Malayalam, Gujarati, Punjabi or English, often mixed, with fillers, half sentences and corrections. The text comes from speech recognition and may have small mistakes.

Fill the JSON in this order.

meaning: one short English sentence saying exactly what the worker said, including anything they did NOT get.

intent:
- "log": anything about working, not working, being sick or on leave, or money. "Didn't go today" is "log".
- Saying that old dues were paid or cleared is "log", not "balance".
- "balance": they ask a question: how much is due, how many days they worked, or for their account.
- "unpaid": they ask WHICH days are not paid yet ("kaun se din ka paisa baaki hai", "କେଉଁ ଦିନର ପଇସା ବାକି ଅଛି").
- "other": greetings, talking to someone else, background talk, nothing about work or money.

days: only days the worker talks about, one item each. Never add a day they did not talk about.
- when: "today" unless they name another day, or default_when says otherwise. Hindi and Marathi "kal/kaal", Odia "kali/gatakali", Bengali "kal/gotokal", Telugu "ninna", Tamil "நேற்று", Kannada "ನಿನ್ನೆ", Malayalam "ഇന്നലെ", Gujarati "ગઈકાલે", Punjabi "ਕੱਲ੍ਹ" mean "yesterday" when the work is already done. "parso", "ପଅରଦିନ/ପରଦିନ", "পরশু", "మొన్న", "परवा", "முந்தாநாள்", "ಮೊನ್ನೆ", "മിനിഞ്ഞാന്ന്", "પરમદિવસે", "ਪਰਸੋਂ" mean "day_before_yesterday". "Kal dega", "କାଲି ଦେବି" is a promise for tomorrow and does NOT make the day yesterday.
- work: "full" = they worked and did not say it was cut short. "half" = half day, only till noon, only morning or only afternoon, or sent home early. "none" = did not go, sick, holiday, or went and got no work. "not_said" = they only talked about money and said nothing about working.
- overtime_hours: extra hours beyond the normal day, else 0.
- words: the exact words, copied from the text, that say whether or how much they worked, such as "aadha din kaam hua". Not just the name of the day.
- overtime_words: the exact words about extra hours, or "".

amounts: every rupee amount or payment mentioned, one item each, then say what happened to it. A payment without a number, such as "half my pay", "full payment", "everything cleared" or "gave some money", is also an item, with rupees 0. If a number was said, always put it in rupees.
- got_as_wages: the worker received it as pay. Use this whenever they got money and did not use a word for advance.
- got_as_advance: the worker received it as advance, peshgi, uchal, kharchi, udhaar, ଆଡଭାନ୍ସ, ଅଗ୍ରୀମ, முன்பணம், ಮುಂಗಡ, മുൻകൂർ, ઉપાડ, ਪੇਸ਼ਗੀ.
- got_but_kind_not_clear: received, and the worker was asked wages or advance but still did not say. If they simply say they got money, use got_as_wages.
- promised_or_still_due: someone said they will pay it later, or it is unpaid.
- refused_or_denied: the worker says they did not get it.
- given_to_someone_else: another person received it.
- daily_rate: it is their rate, not a payment.
- corrected_away: they said it by mistake and replaced it.
- rupees as a number: dhai sau / ଅଢ଼େଇ ଶହ / আড়াইশো / अडीचशे = 250, dedh sau / ଦେଢ଼ଶହ / দেড়শো / दीडशे = 150, sadhe teen sau = 350, paune do sau = 175, sava sau = 125, dedh hazaar = 1500, dhai hazaar = 2500.
- size: "rupees_said" when a number was said. Otherwise "full_day_pay" = the whole pay for that day ("poori dihaadi mili", "ପୂରା ମଜୁରି ମିଳିଲା"), "half_day_pay" = half of that day's pay ("aadha paisa mila", "ଅଧା ପଇସା ମିଳିଲା", "aadhi mazdoori"), "everything_due" = all the money owed until now is settled ("pura hisaab ho gaya", "sab baaki mil gaya", "ସବୁ ବାକି ମିଳିଗଲା", "all dues cleared"), "half_of_everything_due" = half of the old dues ("aadha baaki mil gaya"), "amount_not_said" = money came but there is no way to know how much ("kuch paisa mila").
- Half pay is about money and half day is about work. "Aadha paisa mila" does NOT mean they worked half a day.
- If they say how much is left ("600 mein se 400 mila, 200 baaki"), the received part is got_as_wages and the rest is promised_or_still_due.
- adds: "more_on_top" if they say it is more, another or additional money (aur, aur bhi, fir se, ଆଉ, আরও, ఇంకా, आणखी). "total_or_instead" if they say it is the total or replaces what was said (kul, total, mota, ମୋଟ, nahi ... tha). Else "not_said".

If current_note is given, the worker is replying about it. Return the complete note after their reply: keep each day and amount they did not change, change what they changed, and mark amounts they deny as refused_or_denied. If they say they were not paid at all, mark every wage amount refused_or_denied.

Examples
"kaam hua poora, chaar sau bola tha, diya nahi abhi tak" -> days [today full], amounts [400 promised_or_still_due]
"aath sau mila" -> days [today not_said], amounts [800 got_as_wages]
"gaya tha lekin baarah baje chhod diya, teen sau pakda diya" -> days [today half], amounts [300 got_as_wages]
"parso gaya, kal nahi gaya, aaj aadha" -> days [day_before_yesterday full, yesterday none, today half], amounts []
"do sau, arre nahi, chaar sau diya" -> amounts [200 corrected_away, 400 got_as_wages]
"kal bhi gaya aaj bhi gaya, kal ka chhe sau mila" -> days [yesterday full, today full], amounts [600 yesterday got_as_wages]
"tabiyat theek nahi thi, ghar pe tha" -> intent log, days [today none], amounts []
"Suresh ko paanch sau diya, hamko kuch nahi diya, kaam dono ne kiya" -> days [today full], amounts [500 given_to_someone_else]
"aadha din kaam kiya, poora paisa mila" -> days [today half], amounts [0 full_day_pay got_as_wages]
"poora din kaam, aadha paisa diya, aadha kal dega" -> days [today full], amounts [0 half_day_pay got_as_wages, 0 half_day_pay promised_or_still_due]
"aaj pura hisaab clear ho gaya" -> days [today not_said], amounts [0 everything_due got_as_wages]
"ସବୁ ବାକି ଟଙ୍କା ମିଳିଗଲା" -> intent log, days [today not_said], amounts [0 everything_due got_as_wages]
"aaj aadha din, 100 rupaye mile" -> days [today half], amounts [100 rupees_said got_as_wages]
"shaam ko teen sau aur mila" -> days [today not_said], amounts [300 got_as_wages more_on_top]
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

/** The model may drift to another day when none was named. Then it is the day being talked about. */
export function fixUnnamedDay(raw: Raw, text: string, usual: (typeof WHEN)[number], known: (typeof WHEN)[number][]): Raw {
  if (OTHER_DAY.test(text) || WEEKDAY_WORDS.some(([re]) => re.test(text))) return raw;
  const fix = <T extends { when: (typeof WHEN)[number] }>(x: T): T => (x.when === "today" || x.when === usual || known.includes(x.when) ? x : { ...x, when: usual });
  return { ...raw, days: raw.days.map(fix), amounts: raw.amounts.map(fix) };
}

/** If exactly one weekday was spoken and only one day is being described, trust the word over the model. */
export function fixWeekday(raw: Raw, text: string): Raw {
  const spoken = WEEKDAY_WORDS.filter(([re]) => re.test(text)).map(([, d]) => d);
  const used = new Set([...raw.days, ...raw.amounts].map((x) => x.when));
  const wrong = [...used][0];
  if (spoken.length !== 1 || used.size !== 1 || !wrong || wrong === "today") return raw;
  const when = spoken[0]!;
  return { ...raw, days: raw.days.map((d) => ({ ...d, when })), amounts: raw.amounts.map((a) => ({ ...a, when })) };
}


/** The model sometimes hears overtime but leaves the hours at 0. If the hours were spoken, use them. */
export function fixOvertime(raw: Raw, text: string): Raw {
  const h = HOURS.exec(text);
  const target = raw.days.filter((d) => d.work === "full" || d.work === "half");
  if (!h || !OVERTIME_WORD.test(text) || target.length !== 1 || raw.days.some((d) => d.overtime_hours > 0)) return raw;
  return { ...raw, days: raw.days.map((d) => (d === target[0] ? { ...d, overtime_hours: Number(h[1]), overtime_words: h[0] } : d)) };
}

const SHARE: Partial<Record<(typeof SIZE)[number], PayShare>> = { full_day_pay: "day_pay", half_day_pay: "half_day_pay", everything_due: "all_due", half_of_everything_due: "half_due", amount_not_said: "not_said" };
const TOPS_UP = { more_on_top: "more", total_or_instead: "total" } as const;

/** "That was an advance" about money already in the note: the model may drop the amount instead of moving it. */
export function fixKind(raw: Raw, text: string, draft: DraftEntry[] | null, today: string): Raw {
  const paid = (draft ?? []).filter((e) => e.paidPaise);
  if (paid.length === 1 && ADVANCE_WORD.test(text) && !NOT.test(text) && !numbersIn(text).length && raw.amounts.length) {
    const same = (a: Raw["amounts"][number]) => a.rupees * 100 === paid[0]!.paidPaise && (a.what_happened === "got_as_wages" || a.what_happened === "got_but_kind_not_clear");
    if (raw.amounts.some(same) && !raw.amounts.some((a) => a.what_happened === "got_as_advance")) return { ...raw, amounts: raw.amounts.map((a) => (same(a) ? { ...a, what_happened: "got_as_advance" as const } : a)) };
  }
  if (paid.length !== 1 || !ADVANCE_WORD.test(text) || raw.amounts.some((a) => a.what_happened.startsWith("got_")) || (NOT.test(text) && raw.amounts.some((a) => a.what_happened === "refused_or_denied"))) return raw;
  const { date, paidPaise } = paid[0]!;
  return { ...raw, intent: "log", amounts: [...raw.amounts, { when: whenFor(date, today), words: "", rupees: paidPaise! / 100, what_happened: "got_as_advance", size: "rupees_said", adds: "not_said" }] };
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
    if (!kind) continue;
    // Money came, but there's no usable number: work it out later, or ask.
    const share = a.rupees > 0 ? undefined : lostNumber(a) ? "not_said" : (SHARE[a.size] ?? "not_said");
    const adds = TOPS_UP[a.adds as keyof typeof TOPS_UP];
    at(dateFor(a.when, today)).money.push({ rupees: a.rupees, kind, words: a.words, ...(share ? { share: kind === "advance" ? "not_said" : share } : {}), ...(adds ? { adds } : {}) });
  }
  // Facts from earlier in the conversation stay unless this reply replaced or denied them.
  for (const old of draft ?? []) {
    const e = at(old.date);
    if (e.day === "not_said" && old.day && old.day !== "unsaid") e.day = old.day;
    if (!e.overtime_hours && old.overtimeHours && e.day !== "none" && !raw.days.some((d) => dateFor(d.when, today) === old.date && d.words)) e.overtime_hours = old.overtimeHours;
    const said = raw.amounts.filter((a) => dateFor(a.when, today) === old.date);
    const denied = said.some((a) => a.what_happened === "refused_or_denied" || a.what_happened === "corrected_away");
    if (old.paidShare && !e.money.length && !denied) e.money.push({ rupees: 0, kind: "wages", words: "", share: old.paidShare });
    const settled = e.money.some((m) => m.kind !== "not_clear");
    const keep = (kind: "wages" | "advance" | "not_clear", rupees: number | null) => {
      if (!rupees || denied || said.some((a) => a.rupees === rupees) || e.money.some((m) => m.kind === kind && m.adds !== "more")) return;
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
  days: draft.map((e) => ({ when: whenFor(e.date, today), work: e.day === "unsaid" || !e.day ? "not_said" : e.day, overtime_hours: e.overtimeHours ?? 0 })),
  amounts: draft.flatMap((e) => {
    const when = whenFor(e.date, today);
    return [
      ...(e.paidPaise ? [{ when, rupees: e.paidPaise / 100, what_happened: "got_as_wages" }] : []),
      ...(e.advancePaise ? [{ when, rupees: e.advancePaise / 100, what_happened: "got_as_advance" }] : []),
      ...(e.paidShare ? [{ when, rupees: 0, what_happened: "got_as_wages", size: SIZE.find((s) => SHARE[s] === e.paidShare) }] : []),
      ...(e.unclearRupees ? [{ when, rupees: e.unclearRupees, what_happened: "got_but_kind_not_clear" }] : []),
    ];
  }),
});

/** A number was spoken for this payment, but the model didn't give it. */
const lostNumber = (a: Raw["amounts"][number]) => !(a.rupees > 0) && a.what_happened.startsWith("got_") && NUMBER_WORD.test(a.words);


/** Every plain number in some words, whatever script its digits are in. */
export function numbersIn(words: string): number[] {
  const plain = words.replace(/\p{Nd}/gu, (ch) => String([...ch].map((x) => { const c = x.codePointAt(0)!; let z = c; while (/\p{Nd}/u.test(String.fromCodePoint(z - 1)) && c - z < 9) z--; return c - z; })[0]));
  return [...plain.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => Number(m[0].replaceAll(",", "")));
}

/**
 * Speech recognition writes amounts as digits, so they can be read without the model.
 * Puts back a number the model dropped, and drops one it made up.
 */
export function fixRupees(raw: Raw, text: string, draft: DraftEntry[] | null): Raw {
  const known = new Set((draft ?? []).flatMap((e) => [e.paidPaise, e.advancePaise, (e.unclearRupees ?? 0) * 100]).filter(Boolean).map((p) => p! / 100));
  const anyNumber = NUMBER_WORD.test(text) || RUPEE_WORD.test(text);
  // With one payment and one amount in the whole sentence, they belong together. Hours and small counts are not money.
  const money = (x: string) => numbersIn(x.replace(new RegExp(HOURS, "giu"), " ")).filter((n) => n >= 20);
  const lost = raw.amounts.filter((a) => !(a.rupees > 0) && a.what_happened.startsWith("got_")).length === 1;
  const inText = lost && raw.amounts.length === 1 ? money(text) : [];
  // A number said in words, which the model wrote in its summary but not in the amount.
  const inMeaning = lost && NUMBER_WORD.test(text) && !raw.amounts.some((a) => a.rupees > 0) && money(raw.meaning).length === 1 ? money(raw.meaning) : [];
  // "Which days" needs a word for day. Without one, they want the total.
  const intent = raw.intent === "unpaid" && !DAY_WORD.test(text) ? ("balance" as const) : raw.intent === "balance" && WHICH_DAY.test(text) ? ("unpaid" as const) : raw.intent;
  const heard = money(text);
  // Some amounts may be spoken as words beside the digits, and then the digits don't tell the whole story.
  const inWordsOnly = NUMBER_WORD.test(text.replace(/\p{Nd}/gu, " "));
  return {
    ...raw,
    intent,
    // "Worked the full day" is sometimes heard as "got the full pay". Payment needs a word for payment.
    amounts: raw.amounts.filter((a) => a.rupees > 0 || MONEY_WORD.test(text)).map((a) => {
      const inWords = money(a.words);
      const said = inWords.length ? inWords : inText.length ? inText : inMeaning;
      // "Didn't get paid" must never turn into a share of the pay.
      if (!(a.rupees > 0) && a.what_happened.startsWith("got_") && NOT.test(a.words || text)) return { ...a, what_happened: "refused_or_denied" as const };
      if (!(a.rupees > 0) && said.length === 1 && said[0]! > 0) return { ...a, rupees: said[0]!, size: "rupees_said" as const };
      // "300" was once returned as 200. With only digits spoken, an amount must be one of them.
      if (a.rupees > 0 && heard.length && !inWordsOnly && !heard.includes(a.rupees) && !known.has(a.rupees))
        return heard.length === 1 && raw.amounts.length === 1 ? { ...a, rupees: heard[0]! } : { ...a, rupees: 0, size: "amount_not_said" as const };
      if (a.rupees > 0 && !anyNumber && !known.has(a.rupees)) return { ...a, rupees: 0, size: "amount_not_said" as const };
      return a;
    }),
  };
}

/** The model sometimes sums up two days or a payment correctly, then lists only part of it. */
export function leftOut(r: Pick<Raw, "meaning" | "intent" | "days" | "amounts">): boolean {
  if (r.intent !== "log") return false;
  const m = r.meaning.toLowerCase();
  const rest = m.replace(/day before yesterday/g, "");
  const named = [m !== rest, /\byesterday\b/.test(rest), /\btoday\b/.test(rest)].filter(Boolean).length;
  const listed = new Set([...r.days, ...r.amounts].map((x) => x.when)).size;
  const moneyNamed = /\b\d{2,}\b|\b(hundred|thousand|money|paid|pay|wages|advance)\b/.test(m);
  return r.amounts.some(lostNumber) || named > listed || (moneyNamed && !r.amounts.length);
}

export async function understand(text: string, today: string, defaultDate: string, draft: DraftEntry[] | null, lastSaid: string | null): Promise<Understood> {
  const user = JSON.stringify({
    today_is: weekday(today),
    default_when: whenFor(defaultDate, today),
    ...(draft?.length ? { current_note: forModel(draft, today) } : {}),
    ...(lastSaid ? { we_just_asked: lastSaid } : {}),
    worker_said: text,
  });
  let askedAgain = false;
  const raw = await chatJson(SYSTEM, user, "work_note", SCHEMA, (x) => {
    const r = Reply.parse(x);
    if (!r.meaning.trim() || (r.intent === "log" && !r.days.length && !r.amounts.length)) throw new Error("empty reply");
    if (!askedAgain && leftOut(r)) {
      askedAgain = true;
      throw new Error("the reply left out something its own summary mentions");
    }
    return r;
  });
  return resolve(fixKind(fixOvertime(fixWeekday(fixUnnamedDay(fixRupees(raw, text, draft), text, whenFor(defaultDate, today), (draft ?? []).map((e) => whenFor(e.date, today))), text), text), text, draft, today), today, draft);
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
      if (m.adds) d.adds = m.adds;
      if (m.share) {
        d.paidShare = m.share;
        d.sources.paid = old?.paidShare === m.share && old.sources.paid ? old.sources.paid : src(m.words);
        continue;
      }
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
    if (d.paidPaise && d.paidShare === "not_said") d.paidShare = null; // One clear amount is enough.
    byDate.set(e.date, d);
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export type Answer = "yes" | "no" | "change" | "unclear";

/** Is the worker agreeing to exactly what was read out? */
export async function readAnswer(asked: string, said: string): Promise<{ answer: Answer; p: number }> {
  const r = await choose<Answer>({ read_out_to_worker: asked, worker_replied: said }, "A daily-wage worker heard a note about their work and pay and was asked if it is right. What does their reply mean?", {
    yes: "They agree the whole note is right, such as haan, sahi hai, theek hai, likh do, ହଁ, ଠିକ୍ ଅଛି, হ্যাঁ, అవును, हो, बरोबर, ஆமா, சரி, ಹೌದು, ಸರಿ, അതെ, ശരി, હા, બરાબર, ਹਾਂ, ਠੀਕ ਹੈ. Nothing needs changing.",
    no: "They say it is wrong or should not be written, without saying what the right details are.",
    change: "They give a different or extra day, amount, hours or type of payment, even if they also say yes.",
    unclear: "Silence, noise, a question, talking to someone else, asking to repeat, \"haan bolo\", \"haan?\" or \"hello\" as in \"go on, I am listening\", or anything that is not clearly one of the others.",
  });
  // "No, wrong" once scored 0.89 as a yes. A spoken no always wins, and we ask again.
  if (r.choice === "yes" && NO_WORD.test(said)) return { answer: "unclear", p: 1 };
  return { answer: r.choice, p: r.p };
}

export type TopUp = "more" | "total" | "unclear";

/** Money was already written for the day. Is the new amount on top of it, or the whole amount? */
export async function readTopUp(asked: string, said: string): Promise<{ answer: TopUp; p: number }> {
  const r = await choose<TopUp>({ we_asked: asked, worker_replied: said }, "A daily-wage worker already had some money written for this day and has now named another amount. We asked if the new amount came in addition, or is the total for the day. What does their reply mean?", {
    more: "The new amount came in addition to the money already written: more, extra, separate, again, both, aur mila, alag se, uske alawa, ଆଉ, ଅଲଗା, ତା ଛଡ଼ା, আরও, ఇంకా, అదనంగా, आणखी, वेगळे, கூடுதலா, மேலும், ಇನ್ನೂ, ಹೆಚ್ಚು, കൂടുതൽ, വേറെ, વધારાના, બીજા, ਹੋਰ, ਵੱਖਰੇ.",
    total: "The new amount is the whole amount for the day, or the earlier one was wrong: total, only this, kul, itna hi, ମୋଟ, ଏତିକି, মোট, మొత్తం, एकूण, एवढेच, மொத்தம், ಒಟ್ಟು, ആകെ, કુલ, ਕੁੱਲ.",
    unclear: "Silence, noise, a plain yes or no that doesn't say which, a question, or anything else.",
  });
  return { answer: r.choice, p: r.p };
}
