import { describe, expect, test } from "vitest";
import { PHRASES, readBack, sayBalance, sayUnpaid } from "@/lib/phrases";
import { LANGS } from "@/lib/types";
import { dateFor, fixKind, fixOvertime, fixRupees, fixUnnamedDay, fixWeekday, leftOut, locate, numbersIn, resolve, toDraft } from "@/lib/understand";
import { hasSpeech, wavDurationMs } from "@/lib/wav";
import { NO_WORD } from "@/lib/words";
import { talking, wav } from "./helpers";

const T = "2026-12-25";

describe("spoken day names", () => {
  test("a weekday means the most recent one, never the future", () => {
    expect(dateFor("monday", T)).toBe("2026-12-21");
    expect(dateFor("friday", T)).toBe(T);
    expect(dateFor("saturday", T)).toBe("2026-12-19");
  });
});

describe("what counts as money received", () => {
  const amount = (what_happened: string, rupees = 500, words = "x") => ({ when: "today", words, rupees, what_happened }) as never;
  const raw = (days: object[], amounts: object[]) => ({ meaning: "", intent: "log", days, amounts }) as never;
  const full = { when: "today", words: "काम किया", work: "full", overtime_hours: 0, overtime_words: "" };
  test.each(["promised_or_still_due", "refused_or_denied", "given_to_someone_else", "daily_rate", "corrected_away"])("%s is never recorded", (w) => {
    expect(resolve(raw([full], [amount(w)]), T).entries[0]!.money).toEqual([]);
  });
  test("money alone does not invent a day of work", () => {
    const r = resolve(raw([{ ...full, words: "पाँच सौ मिला" }], [amount("got_as_wages", 500, "पाँच सौ मिला आज")]), T);
    expect(r.entries[0]).toMatchObject({ day: "not_said", money: [{ rupees: 500, kind: "wages" }] });
  });
  const draft = [{ date: T, day: "full" as const, overtimeHours: null, paidPaise: 50_000, advancePaise: null, unclearRupees: null, sources: {} }];
  test("an earlier amount survives a reply that doesn't mention it", () => {
    expect(resolve(raw([{ ...full, work: "half", words: "आधा" }], []), T, draft).entries[0]).toMatchObject({ day: "half", money: [{ rupees: 500 }] });
  });
  test("a new amount replaces the old one, and a denial removes it", () => {
    expect(resolve(raw([], [amount("got_as_wages", 300)]), T, draft).entries[0]!.money.map((m) => m.rupees)).toEqual([300]);
    expect(resolve(raw([], [amount("refused_or_denied", 500)]), T, draft).entries[0]!.money).toEqual([]);
  });
  test("a spoken weekday beats the model's guess, but only when it is unambiguous", () => {
    const r = raw([{ ...full, when: "wednesday" }], [{ ...(amount("got_as_wages") as object), when: "wednesday" }]);
    expect(resolve(fixWeekday(r, "सोमवार को काम किया"), T).entries.map((e) => e.date)).toEqual(["2026-12-21"]);
    expect(fixWeekday(r, "सोमवार और मंगलवार को काम किया")).toBe(r);
    const promise = raw([full], []);
    expect(fixWeekday(promise, "worked today, he will pay Saturday")).toBe(promise);
  });
  test.each([["2 घंटा ओवरटाइम", 2], ["3 ଘଣ୍ଟା ଓଭରଟାଇମ", 3], ["1.5 hours overtime", 1.5], ["2 తాస్", 0], ["8 घंटा काम किया", 0]])("overtime spoken as %s gives %s hours", (text, want) => {
    expect(fixOvertime(raw([full], []), `पूरा दिन काम किया ${text}`).days[0]!.overtime_hours).toBe(want);
  });
  test("absurd amounts and hours are ignored", () => {
    const u = { intent: "log" as const, entries: [{ date: T, day: "full" as const, day_words: "", overtime_hours: 40, overtime_words: "", money: [{ rupees: 5_000_000, kind: "wages" as const, words: "" }, { rupees: -5, kind: "wages" as const, words: "" }] }] };
    expect(toDraft(u, { text: "", words: [] }, { id: "c", sha256: "s" }, null)[0]).toMatchObject({ overtimeHours: null, paidPaise: null });
  });
});

describe("linking words to audio", () => {
  const t = { text: "", words: [["हाँ", 0, 0.4], ["पूरा", 0.5, 0.8], ["दिन,", 0.8, 1.1], ["दो", 1.5, 1.7], ["सौ", 1.7, 2]].map(([text, start, end]) => ({ text, start, end })) as never };
  test("finds a phrase across punctuation", () => expect(locate("पूरा दिन", t)).toEqual({ start: 0.5, end: 1.1 }));
  test("returns nothing for words that were not spoken", () => {
    expect(locate("तीन सौ", t)).toBeNull();
    expect(locate("", t)).toBeNull();
  });
});

describe("spoken text", () => {
  const e = { date: T, day: "half" as const, overtimeHours: 2, paidPaise: 25_000, advancePaise: 50_000, unclearRupees: null, sources: {} };
  test.each(LANGS)("%s reads back every amount and leaves no gaps", (l) => {
    const s = readBack([e], T, l, true);
    for (const x of ["2", "250", "500", PHRASES[l].day.half, PHRASES[l].changes, PHRASES[l].isRight]) expect(s).toContain(x);
    expect(s).not.toMatch(/undefined|null|NaN/);
  });
  test.each(LANGS)("%s names unpaid days, cuts long lists short, and never says a blank", (l) => {
    const day = (n: number) => ({ date: `2026-12-${n}`, earnedPaise: 60_000, leftPaise: n * 100 });
    const s = sayUnpaid({ oldPaise: 77_700, days: [10, 11, 12, 24, 25, 26].map(day) }, "2026-12-26", l);
    for (const x of ["777", "10", "24"]) expect(s).toContain(x);
    expect(s).not.toMatch(/undefined|null|NaN|\$\{/);
    expect(sayUnpaid({ oldPaise: 0, days: [] }, "2026-12-26", l)).toBe(PHRASES[l].allPaid);
  });
  test("owed and overpaid sound different", () => {
    const b = { openingPaise: 0, daysWorked: 1.5, earnedPaise: 90_000, paidPaise: 0, advancePaise: 100_000, unpricedOvertimeHours: 0 };
    expect(sayBalance({ ...b, duePaise: -10_000 }, "en")).toContain("100 rupees extra");
  });
});

describe("is anyone speaking", () => {
  const steady = (amp: number) => { const b = wav(2); for (let i = 44; i < b.length; i += 2) b.writeInt16LE(Math.round(Math.random() * amp * 2 - amp), i); return b; };
  test("silence, hiss and a loud machine are not speech", () => {
    expect(hasSpeech(wav(2))).toBe(false);
    expect(hasSpeech(steady(60))).toBe(false);
    expect(hasSpeech(steady(9000))).toBe(false);
  });
  test("a constant offset from a cheap microphone is not speech", () => { const b = wav(1); for (let i = 44; i < b.length; i += 2) b.writeInt16LE(4000, i); expect(hasSpeech(b)).toBe(false); });
  test("quiet talking and talking over noise are speech", () => {
    expect(hasSpeech(talking(1, 700))).toBe(true);
    expect(hasSpeech(talking(2, 6000, 1500))).toBe(true);
  });
});

describe("audio files", () => {
  test("measures length", () => expect(wavDurationMs(wav(1.5))).toBe(1500));
  test.each([["empty", Buffer.alloc(0)], ["text", Buffer.from("hello ".repeat(20))], ["cut off", wav(1).subarray(0, 30)]])("rejects %s", (_n, b) => expect(() => wavDurationMs(b)).toThrow());
  test("a header that lies about its size cannot claim more audio than it has", () => {
    const b = wav(1);
    b.writeUInt32LE(0xffffffff, 40);
    expect(wavDurationMs(b)).toBe(1000);
  });
});

describe("replies that leave something out", () => {
  const day = (when: "today" | "yesterday") => ({ when, words: "", work: "full" as const, overtime_hours: 0, overtime_words: "" });
  const r = (meaning: string, days: ReturnType<typeof day>[]) => ({ meaning, intent: "log" as const, days, amounts: [] });
  test("a day named in the summary but not listed", () => {
    expect(leftOut(r("Yesterday was half a day and today full", [day("yesterday")]))).toBe(true);
    expect(leftOut(r("Yesterday was half a day and today full", [day("yesterday"), day("today")]))).toBe(false);
  });
  test("money named in the summary but not listed", () => {
    expect(leftOut(r("Worked today and got 200", [day("today")]))).toBe(true);
    expect(leftOut(r("Worked the full day", [day("today")]))).toBe(false);
  });
});

describe("questions about money", () => {
  const ask = (intent: "balance" | "unpaid", text: string) => fixRupees({ meaning: "x", intent, days: [], amounts: [] }, text, null).intent;
  test.each(["किस किस दिन का पैसा बाकी है?", "कौन से दिन का बाकी है", "କେଉଁ ଦିନର ପଇସା ବାକି ଅଛି?", "কোন দিনের টাকা বাকি আছে?", "ఏ రోజు డబ్బులు బాకీ ఉన్నాయి?", "कोणत्या दिवसाचे पैसे बाकी आहेत?", "எந்த நாளுக்குப் பணம் பாக்கி இருக்கிறது?", "ಯಾವ ದಿನದ ಹಣ ಬಾಕಿ ಇದೆ?", "ഏത് ദിവസത്തെ പണമാണ് ബാക്കി?", "કયા દિવસના પૈસા બાકી છે?", "ਕਿਹੜੇ ਦਿਨ ਦੇ ਪੈਸੇ ਬਾਕੀ ਹਨ?", "which days are unpaid?"])("%s lists the days", (q) => expect(ask("balance", q)).toBe("unpaid"));
  test.each(["ମୋର କେତେ ଟଙ୍କା ବାକି ଅଛି?", "मेरा कितना बाकी है", "how much is due"])("%s gives the total", (q) => expect(ask("unpaid", q)).toBe("balance"));
  test("how many days worked stays a total", () => expect(ask("balance", "कितने दिन काम किया")).toBe("balance"));
});

describe("a spoken no", () => {
  test.each(["না ভুল", "नहीं", "ना", "ना ना ठीक नहीं", "गलत है", "ନା", "ନାଇଁ ଭୁଲ୍ ଅଛି", "కాదు", "తప్పు", "नाही", "चूक आहे", "இல்லை", "தப்பு", "ಇಲ್ಲ", "ತಪ್ಪು", "അല്ല", "തെറ്റാണ്", "ના", "ખોટું છે", "ਨਹੀਂ", "ਗਲਤ ਹੈ", "no", "that's wrong", "galat hai"])("%s", (s) => expect(NO_WORD.test(s)).toBe(true));
  test.each(["हाँ", "हाँ, सही है", "बिल्कुल", "ହଁ, ଠିକ୍ ଅଛି", "ହଁ ଲେଖିଦିଅ", "হ্যাঁ, ঠিক আছে", "అవును, సరిగ్గా ఉంది", "हो, बरोबर आहे", "ஆமாம், சரிதான்", "ಹೌದು, ಸರಿ ಇದೆ", "അതെ, ശരിയാണ്", "હા, બરાબર છે", "ਹਾਂ ਜੀ, ਠੀਕ ਹੈ", "yes", "yes, right"])("%s is not a no", (s) => expect(NO_WORD.test(s)).toBe(false));
});

describe("which day is meant", () => {
  const raw = { meaning: "got 100 more", intent: "log" as const, days: [], amounts: [{ when: "day_before_yesterday" as const, words: "", rupees: 100, what_happened: "got_as_wages" as const, size: "rupees_said" as const, adds: "more_on_top" as const }] };
  test("no day named means the day being talked about", () => {
    expect(fixUnnamedDay(raw, "બીજા 100 રૂપિયા વધારે મળ્યા.", "today", []).amounts[0]!.when).toBe("today");
    expect(fixUnnamedDay(raw, "100 more", "yesterday", []).amounts[0]!.when).toBe("yesterday");
  });
  test.each(["परसों 100 मिले", "ପଅରଦିନ 100 ମିଳିଲା", "మొన్న 100 వచ్చాయి", "ਪਰਸੋਂ 100 ਮਿਲੇ", "2 days ago got 100", "बुधवार को 100 मिले"])("%s keeps its day", (t) => expect(fixUnnamedDay(raw, t, "today", []).amounts[0]!.when).toBe("day_before_yesterday"));
  test("a day already in the note stays", () => expect(fixUnnamedDay(raw, "और 100", "today", ["day_before_yesterday"]).amounts[0]!.when).toBe("day_before_yesterday"));
});

describe("putting money in the right place", () => {
  const amt = (rupees: number) => ({ meaning: "x", intent: "log" as const, days: [], amounts: [{ when: "today" as const, words: "", rupees, what_happened: "got_as_wages" as const, size: "rupees_said" as const, adds: "not_said" as const }] });
  test("an amount that differs from the only number heard is corrected", () => {
    expect(fixRupees(amt(200), "आज काम किया, 300 रुपये मिले", null).amounts[0]!.rupees).toBe(300);
    expect(fixRupees(amt(200), "300 में से कुछ, 500 रेट है", null).amounts[0]!.rupees).toBe(0);
    expect(fixRupees(amt(250), "ढाई सौ मिले", null).amounts[0]!.rupees).toBe(250);
    expect(fixRupees(amt(500), "200 मिले और तीन सौ भी", null).amounts[0]!.rupees).toBe(500);
  });
  test("overtime hours are never added to the money", () => {
    const raw = { meaning: "600 and 2 hours overtime", intent: "log" as const, days: [], amounts: [["600 cash mila", 600], ["2 ghanta OT", 0]].map(([words, rupees]) => ({ when: "today" as const, words: words as string, rupees: rupees as number, what_happened: "got_as_wages" as const, size: "rupees_said" as const, adds: "not_said" as const })) };
    expect(fixRupees(raw, "aaj full day kiya, 600 cash mila, 2 ghanta OT bhi", null).amounts.map((a) => a.rupees)).toEqual([600, 0]);
  });
  test("a number said in words is taken from the summary", () => {
    const raw = { meaning: "Worked a full day and was given 300 rupees, the rest on Saturday", intent: "log" as const, days: [], amounts: [{ when: "today" as const, words: "", rupees: 0, what_happened: "got_as_wages" as const, size: "rupees_said" as const, adds: "not_said" as const }, { when: "today" as const, words: "", rupees: 0, what_happened: "promised_or_still_due" as const, size: "amount_not_said" as const, adds: "not_said" as const }] };
    expect(fixRupees(raw, "full day only, he gave three hundred, balance Saturday", null).amounts[0]!.rupees).toBe(300);
  });
  test("money already in the note becomes an advance when they say so", () => {
    const note = [{ date: "2026-12-25", day: "full" as const, overtimeHours: null, paidPaise: 50_000, advancePaise: null, unclearRupees: null, sources: {} }];
    const said = { meaning: "advance", intent: "log" as const, days: [], amounts: [{ when: "today" as const, words: "", rupees: 500, what_happened: "got_but_kind_not_clear" as const, size: "rupees_said" as const, adds: "not_said" as const }] };
    expect(resolve(fixKind(said, "वो तो एडवांस था", note, "2026-12-25"), "2026-12-25", note).entries[0]!.money).toMatchObject([{ rupees: 500, kind: "advance" }]);
  });
  test("working a full day is not being paid for it", () => {
    const raw = { meaning: "worked", intent: "log" as const, days: [{ when: "today" as const, words: "ପୁରା ଦିନ କାମ କଲି", work: "full" as const, overtime_hours: 0, overtime_words: "" }], amounts: [{ when: "today" as const, words: "", rupees: 0, what_happened: "got_as_wages" as const, size: "full_day_pay" as const, adds: "not_said" as const }] };
    expect(resolve(fixRupees(raw, "ହଁ, ପୁରା ଦିନ କାମ କଲି।", null), "2026-12-25").entries).toMatchObject([{ day: "full", money: [] }]);
  });
  const got = (words: string, rupees: number) => ({ meaning: "x", intent: "log" as const, days: [], amounts: [{ when: "today" as const, words, rupees, what_happened: "got_as_wages" as const, size: "amount_not_said" as const, adds: "not_said" as const }] });
  test("reads digits in any script", () => {
    expect(numbersIn("₹1,200 और ५००, ୩୦୦")).toEqual([1200, 500, 300]);
  });
  test("a number that was heard is used even if the model drops it", () => {
    expect(fixRupees(got("100 रुपये मिले", 0), "आज आधा दिन काम किया, 100 रुपये मिले", null).amounts[0]).toMatchObject({ rupees: 100, size: "rupees_said" });
  });
  test.each(["पैसा नहीं मिला", "ପଇସା ମିଳିଲା ନାହିଁ", "টাকা পাইনি", "డబ్బులు ఇవ్వలేదు", "पैसे मिळाले नाही", "didn't get paid"])("%s is not a payment", (words) => {
    const raw = got(words, 0);
    raw.amounts[0]!.size = "full_day_pay" as never;
    expect(resolve(fixRupees(raw, words, null), "2026-12-25").entries).toEqual([]);
  });
  test("an amount is found in the sentence, but hours are not money", () => {
    expect(fixRupees(got("ମିଳିଲା", 0), "ସନ୍ଧ୍ୟାରେ ଆଉ ₹200 ମିଳିଲା।", null).amounts[0]!.rupees).toBe(200);
    expect(fixRupees(got("कुछ पैसा मिला", 0), "2 घंटे ओवरटाइम, कुछ पैसा मिला", null).amounts[0]!.rupees).toBe(0);
  });
  test("a number nobody said is not used", () => {
    expect(fixRupees(got("और मिले", 300), "उसके अलावा और मिले", null).amounts[0]).toMatchObject({ rupees: 0, size: "amount_not_said" });
    const note = [{ date: "2026-12-25", day: "full" as const, overtimeHours: null, paidPaise: 30_000, advancePaise: null, unclearRupees: null, sources: {} }];
    expect(fixRupees(got("", 300), "हाँ और वो आधा दिन था", note).amounts[0]!.rupees).toBe(300);
  });
  test("a spoken number is never replaced by a share of the pay", () => {
    const raw = { meaning: "half day, got money", intent: "log" as const, days: [], amounts: [{ when: "today" as const, words: "ତିନି ଶହ ମିଳିଲା", rupees: 0, what_happened: "got_as_wages" as const, size: "half_day_pay" as const, adds: "not_said" as const }] };
    expect(leftOut(raw)).toBe(true);
    expect(resolve(raw, "2026-12-25").entries[0]!.money[0]!.share).toBe("not_said");
  });
  const T25 = "2026-12-25";
  const note = [{ date: T25, day: "full" as const, overtimeHours: null, paidPaise: 50_000, advancePaise: null, unclearRupees: null, sources: {} }];
  const none = { meaning: "that was an advance", intent: "log" as const, days: [], amounts: [] };
  test("'that was an advance' moves the amount instead of losing it", () => {
    const e = resolve(fixKind(none, "वो तो एडवांस था", note, T25), T25, note).entries;
    expect(e).toMatchObject([{ day: "full", money: [{ rupees: 500, kind: "advance" }] }]);
  });
  test("other replies are left alone", () => {
    expect(fixKind(none, "ठीक है", note, T25)).toBe(none);
    expect(fixKind(none, "वो तो एडवांस था", null, T25)).toBe(none);
  });
  test("a spoken weekday beats the model's guess, but not when it means today", () => {
    const raw = (when: "today" | "day_before_yesterday") => ({ ...none, days: [{ when, words: "", work: "full" as const, overtime_hours: 0, overtime_words: "" }] });
    expect(fixWeekday(raw("day_before_yesterday"), "सोमवार को काम किया").days[0]!.when).toBe("monday");
    expect(fixWeekday(raw("today"), "आज शुक्रवार है, काम किया").days[0]!.when).toBe("today");
  });
});
