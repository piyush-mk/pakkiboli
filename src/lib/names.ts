import { convertScript } from "./sarvam";
import type { Queryable } from "./db";
import type { Lang } from "./types";

// The full stop "।" sits in the Hindi block but every northern script uses it, so it is left out.
const SCRIPTS: [RegExp, Lang][] = [
  [/[\u0B00-\u0B7F]/, "od"], [/[\u0900-\u0963\u0966-\u097F]/, "hi"], [/[\u0980-\u09FF]/, "bn"], [/[\u0C00-\u0C7F]/, "te"], [/[\u0B80-\u0BFF]/, "ta"], [/[\u0C80-\u0CFF]/, "kn"], [/[\u0D00-\u0D7F]/, "ml"], [/[\u0A80-\u0AFF]/, "gu"], [/[\u0A00-\u0A7F]/, "pa"], [/[A-Za-z]/, "en"],
];
export const scriptOf = (s: string): Lang | null => SCRIPTS.find(([re]) => re.test(s))?.[1] ?? null;
const family = (l: Lang) => (l === "mr" ? "hi" : l);

const BLOCK: Record<Exclude<Lang, "en">, number> = { hi: 0x900, mr: 0x900, bn: 0x980, od: 0xb00, te: 0xc00, ta: 0xb80, kn: 0xc80, ml: 0xd00, gu: 0xa80, pa: 0xa00 };
/** Positions within the block. A list is several letters, and 0 is nothing. */
type Swap = Record<number, number | number[]>;
const SHORT_VOWELS: Swap = { 0x46: 0x47, 0x4a: 0x4b, 0x0e: 0x0f, 0x12: 0x13, 0x31: 0x30, 0x34: 0x33 };
const OPEN_VOWELS: Swap = { 0x49: 0x4b, 0x11: 0x13, 0x45: 0x47, 0x0d: 0x0f };
/** Letters that one script lacks or writes differently. */
const TO_SHARED: Partial<Record<Lang, Swap>> = {
  od: { 0x71: 0x35, 0x5f: 0x2f }, te: SHORT_VOWELS, kn: SHORT_VOWELS, ta: { ...SHORT_VOWELS, 0x29: 0x28 }, pa: { 0x70: 0x02, 0x71: 0 },
  ml: { ...SHORT_VOWELS, 0x57: 0x4c, 0x7a: [0x23, 0x4d], 0x7b: [0x28, 0x4d], 0x7c: [0x30, 0x4d], 0x7d: [0x32, 0x4d], 0x7e: [0x33, 0x4d] },
};
const FROM_SHARED: Partial<Record<Lang, Swap>> = {
  od: { ...OPEN_VOWELS, 0x35: 0x71 }, bn: { ...OPEN_VOWELS, 0x35: 0x2c, 0x33: 0x32 },
  te: { ...OPEN_VOWELS, 0x3c: 0 }, kn: { ...OPEN_VOWELS, 0x3c: 0, 0x01: 0x02 }, ml: { ...OPEN_VOWELS, 0x3c: 0, 0x01: 0x02 },
  pa: { ...OPEN_VOWELS, 0x36: [0x38, 0x3c], 0x37: [0x38, 0x3c], 0x43: [0x4d, 0x30, 0x3f], 0x0b: [0x30, 0x3f] },
  // Tamil has one letter where others have four.
  ta: { ...OPEN_VOWELS, 0x3c: 0, 0x01: [0x2e, 0x4d], 0x02: [0x2e, 0x4d], 0x16: 0x15, 0x17: 0x15, 0x18: 0x15, 0x1b: 0x1a, 0x1d: 0x1c, 0x20: 0x1f, 0x21: 0x1f, 0x22: 0x1f, 0x25: 0x24, 0x26: 0x24, 0x27: 0x24, 0x2b: 0x2a, 0x2c: 0x2a, 0x2d: 0x2a, 0x36: 0x37, 0x43: [0x4d, 0x30, 0x41], 0x0b: [0x30, 0x41] },
};
const list = (x: number | number[]) => (Array.isArray(x) ? x : x ? [x] : []);

/** Indian scripts place matching letters at matching positions, so names convert letter for letter. */
export function betweenIndian(name: string, from: Exclude<Lang, "en">, to: Exclude<Lang, "en">): string {
  return [...name.normalize("NFC")].map((ch) => {
    const at = ch.codePointAt(0)! - BLOCK[from];
    if (at < 0 || at > 0x7f || at === 0x64 || at === 0x65) return ch;
    return list(TO_SHARED[from]?.[at] ?? at).flatMap((x) => list(FROM_SHARED[to]?.[x] ?? x)).map((x) => String.fromCodePoint(BLOCK[to] + x)).filter((x) => /\P{Cn}/u.test(x)).join("");
  }).join("").normalize("NFC");
}

/** Rewrites a name in the reader's script. Only English needs Sarvam, because its spelling isn't one letter per sound. */
export async function nameIn(name: string, lang: Lang, convert = convertScript): Promise<string> {
  const from = scriptOf(name);
  if (!from || from === family(lang)) return name;
  if (from !== "en" && lang !== "en") return betweenIndian(name, from, lang) || name;
  const tidy = (await convert(name, from, lang)).replace(/[\u200b-\u200d]/g, "").trim();
  if (!tidy) return name;
  return lang === "en" ? tidy.replace(/(^|\s)\p{Ll}/gu, (c) => c.toUpperCase()) : tidy;
}

export interface Shown { contractorName: string; site: string | null }

/** Names as shown on screen, remembered per language. The ledger always keeps what was first entered. */
export async function shownNames(q: Queryable, jobId: string, lang: Lang, job: Shown, make = true): Promise<Shown> {
  const { rows } = await q.query<{ contractor: string; site: string | null }>("select contractor, site from shown_name where job_id=$1 and lang=$2", [jobId, lang]);
  if (rows[0]) return { contractorName: rows[0].contractor, site: rows[0].site };
  if (!make) return job;
  try {
    const [contractorName, site] = await Promise.all([nameIn(job.contractorName, lang), job.site ? nameIn(job.site, lang) : null]);
    await q.query("insert into shown_name(job_id, lang, contractor, site) values($1,$2,$3,$4) on conflict do nothing", [jobId, lang, contractorName, site]);
    return { contractorName, site };
  } catch {
    return job; // Shown as entered this time, and tried again on the next load.
  }
}

/** For names shown without a network call: exact between Indian scripts, otherwise as entered. */
export function quickName(name: string, lang: Lang): string {
  const from = scriptOf(name);
  return from && from !== "en" && lang !== "en" && from !== family(lang) ? betweenIndian(name, from, lang) || name : name;
}
