import { describe, expect, test } from "vitest";
import { PHRASES, readBack, sayBalance } from "@/lib/phrases";
import { LANGS } from "@/lib/types";
import { dateFor, fixOvertime, fixWeekday, locate, resolve, toDraft } from "@/lib/understand";
import { hasSpeech, wavDurationMs } from "@/lib/wav";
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
  test("owed and overpaid sound different", () => {
    const b = { daysWorked: 1.5, earnedPaise: 90_000, paidPaise: 0, advancePaise: 100_000, unpricedOvertimeHours: 0 };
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
