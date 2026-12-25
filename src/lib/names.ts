import { convertScript } from "./sarvam";
import type { Queryable } from "./db";
import type { Lang } from "./types";

// The full stop "।" sits in the Hindi block but every northern script uses it, so it is left out.
const SCRIPTS: [RegExp, Lang][] = [
  [/[\u0B00-\u0B7F]/, "od"], [/[\u0900-\u0963\u0966-\u097F]/, "hi"], [/[\u0980-\u09FF]/, "bn"], [/[\u0C00-\u0C7F]/, "te"], [/[A-Za-z]/, "en"],
];
export const scriptOf = (s: string): Lang | null => SCRIPTS.find(([re]) => re.test(s))?.[1] ?? null;
const family = (l: Lang) => (l === "mr" ? "hi" : l);

const BLOCK: Record<Exclude<Lang, "en">, number> = { hi: 0x900, mr: 0x900, bn: 0x980, od: 0xb00, te: 0xc00 };
/** Letters that one script lacks or writes differently, as positions within the block. */
const TO_SHARED: Partial<Record<Lang, Record<number, number>>> = { od: { 0x71: 0x35, 0x5f: 0x2f }, te: { 0x46: 0x47, 0x4a: 0x4b, 0x0e: 0x0f, 0x12: 0x13, 0x31: 0x30 } };
const FROM_SHARED: Partial<Record<Lang, Record<number, number>>> = {
  od: { 0x35: 0x71, 0x49: 0x4b, 0x11: 0x13, 0x45: 0x47, 0x0d: 0x0f },
  bn: { 0x35: 0x2c, 0x33: 0x32, 0x49: 0x4b, 0x11: 0x13, 0x45: 0x47, 0x0d: 0x0f },
  te: { 0x3c: 0, 0x49: 0x4b, 0x11: 0x13, 0x45: 0x47, 0x0d: 0x0f },
};

/** Indian scripts place matching letters at matching positions, so names convert letter for letter. */
export function betweenIndian(name: string, from: Exclude<Lang, "en">, to: Exclude<Lang, "en">): string {
  return [...name.normalize("NFD")].map((ch) => {
    const at = ch.codePointAt(0)! - BLOCK[from];
    if (at < 0 || at > 0x7f || at === 0x64 || at === 0x65) return ch;
    const shared = TO_SHARED[from]?.[at] ?? at;
    const target = FROM_SHARED[to]?.[shared] ?? shared;
    const out = target ? String.fromCodePoint(BLOCK[to] + target) : "";
    return /\P{Cn}/u.test(out) ? out : "";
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
