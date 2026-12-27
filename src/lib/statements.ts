import { createHash, randomUUID } from "node:crypto";
import { appendEvent, readEvents, type Db, type Queryable } from "./db";
import type { Worker } from "./engine";
import { statements, type Statement } from "./ledger";
import { translate } from "./sarvam";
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

/** The statement in the reader's language, translated once and remembered. Null if it can't be translated now. */
export async function inLanguage(q: Queryable, s: Statement, lang: Lang, make = translate): Promise<string | null> {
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
