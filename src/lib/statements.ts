import { createHash, randomUUID } from "node:crypto";
import { appendEvent, readEvents, type Db, type Queryable } from "./db";
import type { Worker } from "./engine";
import { statements, type Statement } from "./ledger";
import { z } from "zod";
import { chatJson, choose } from "./sarvam";
import type { Lang } from "./types";
import { numbersIn } from "./understand";

export const MAX_STATEMENTS = 20;

/** Cleaned text is used only if it says no number the worker didn't say. */
export const trusted = (r: { text: string; transcript: string }): string => {
  const said = new Set(numbersIn(r.transcript));
  return r.text && numbersIn(r.text).every((n) => said.has(n)) ? r.text : r.transcript;
};

export async function saveClip(q: Queryable, w: Worker, wav: Buffer, ms: number, text: string): Promise<string> {
  const id = randomUUID();
  await q.query("insert into clip(id, worker_id, sha256, bytes, duration_ms, transcript) values($1,$2,$3,$4,$5,$6)", [id, w.id, createHash("sha256").update(wav).digest("hex"), wav, ms, text]);
  return id;
}

/** Puts the worker's own recording and its text on the record. Returns false if the clip isn't theirs or is already there. */
export async function keepStatement(db: Db, w: Worker, clipId: string, now = new Date()): Promise<boolean> {
  return db.tx(async (q) => {
    await q.query("select id from job where id=$1 for update", [w.jobId]);
    const { rows } = await q.query<{ sha256: string; transcript: string | null }>("select sha256, transcript from clip where id=$1 and worker_id=$2", [clipId, w.id]);
    const events = await readEvents(q, w.jobId);
    if (!rows[0]?.transcript || events.some((e) => e.body.type === "statement" && e.body.source.clipId === clipId) || statements(events).length >= MAX_STATEMENTS) return false;
    await appendEvent(q, w.jobId, { type: "statement", text: rows[0].transcript, lang: w.lang, source: { clipId, sha256: rows[0].sha256, start: null, end: null } }, now);
    return true;
  });
}

export async function removeStatement(db: Db, w: Worker, statementId: string, now = new Date()): Promise<boolean> {
  return db.tx(async (q) => {
    await q.query("select id from job where id=$1 for update", [w.jobId]);
    if (!statements(await readEvents(q, w.jobId)).some((s) => s.id === statementId)) return false;
    await appendEvent(q, w.jobId, { type: "statement_removed", statementId }, now);
    return true;
  });
}

const LANGUAGE: Record<Lang, [name: string, script: RegExp]> = {
  hi: ["Hindi", /\p{Script=Devanagari}/u], mr: ["Marathi", /\p{Script=Devanagari}/u], od: ["Odia", /\p{Script=Oriya}/u], bn: ["Bengali", /\p{Script=Bengali}/u], te: ["Telugu", /\p{Script=Telugu}/u],
  ta: ["Tamil", /\p{Script=Tamil}/u], kn: ["Kannada", /\p{Script=Kannada}/u], ml: ["Malayalam", /\p{Script=Malayalam}/u], gu: ["Gujarati", /\p{Script=Gujarati}/u], pa: ["Punjabi, in Gurmukhi script", /\p{Script=Gurmukhi}/u], en: ["English", /[a-z]/i],
};
const Reply = z.object({ who_must_pay_whom: z.string(), translation: z.string().trim().min(1) });
const system = (from: Lang, to: Lang) => `A daily-wage worker in India described a problem with their contractor, in ${LANGUAGE[from][0]}. It will be read by a labour helpline, so a wrong word can harm the worker. Translate it into plain ${LANGUAGE[to][0]}.

First write who_must_pay_whom in English: who still has to pay, and to whom. Indian languages often leave the person out. "7200 baaki hai", "7200 ଟଙ୍କା ବାକି ଅଛି" or "2800 பாக்கி இருக்கு" from a worker about unpaid wages means the CONTRACTOR still has to pay the WORKER. The worker owes money only if they clearly say they took an advance or must give something back. In the translation, say it so that this cannot be misread.

Rules: keep the first person. Keep every name, number and event, in the same order. Use the ordinary word for contractor. Do not add feelings, reasons or facts. Do not soften or leave anything out. Write only the translation, on one line, with every word in the script of the new language and digits as 0-9. If the original is unclear, stay just as unclear.`;

/** How sure the separate check must be before a translation is shown. */
const SAME = 0.9;

/** A second opinion from a different model. */
export const sameMeaning = (said: string, translation: string) =>
  choose({ worker_said: said, translation }, "A worker spoke about their contractor, and it was translated. Does the translation say the same thing? Compare who did what, who still has to pay whom, amounts, days and events. If the worker says wages or money are 'baaki', due or pending, the contractor has to pay the worker.", {
      same: "Every fact is the same, including who has to pay whom.",
      different: "Something is missing, added or changed, or it says or suggests that the wrong person has to pay.",
    });

/**
 * Translates, then asks a different model whether the meaning survived, above all who owes whom.
 * General translation models got that wrong on short spoken sentences, so nothing unchecked is shown.
 */
export async function translateStatement(text: string, from: Lang, to: Lang): Promise<string> {
  const numbers = (x: string) => numbersIn(x).sort((a, b) => a - b).join();
  for (let attempt = 0; attempt < 2; attempt++) {
    const { translation } = await chatJson(system(from, to), text, "translation",
      { type: "object", additionalProperties: false, required: ["who_must_pay_whom", "translation"], properties: { who_must_pay_whom: { type: "string" }, translation: { type: "string" } } },
      (x) => {
        const r = Reply.parse(x);
        if (numbers(r.translation) !== numbers(text)) throw new Error("a number changed");
        // Another Indian script in the middle means a word was left untranslated. The full stop "।" is shared.
        const others = Object.values(LANGUAGE).some(([, script]) => script.source !== LANGUAGE[to][1].source && script.source !== LANGUAGE.en[1].source && script.test(r.translation.replace(/[।॥]/g, "")));
        if (others || r.translation.includes("\n") || !LANGUAGE[to][1].test(r.translation) || (to !== "en" && /[a-z]{4,}/i.test(r.translation) && !/[a-z]{4,}/i.test(text))) throw new Error("wrong language");
        return r;
      });
    const same = await sameMeaning(text, translation);
    if (same.choice === "same" && same.p >= SAME) return translation;
  }
  throw new Error("no translation could be trusted");
}

/** The statement in the reader's language, translated once and remembered. Null if it can't be translated now. */
export async function inLanguage(q: Queryable, s: Statement, lang: Lang, make = translateStatement): Promise<string | null> {
  if (s.lang === lang) return null;
  const { rows } = await q.query<{ text: string }>("select text from translated where event_id=$1 and lang=$2", [s.id, lang]);
  if (rows[0]) return rows[0].text;
  try {
    const text = await make(s.text, s.lang, lang);
    await q.query("insert into translated(event_id, lang, text) values($1,$2,$3) on conflict do nothing", [s.id, lang, text]);
    return text;
  } catch {
    return null;
  }
}
