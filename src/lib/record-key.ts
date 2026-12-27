import { randomInt, scrypt } from "node:crypto";
import { promisify } from "node:util";
import type { Db, Queryable } from "./db";

const slow = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;

/** Slow on purpose: the number is short enough to type, so a stolen database must not make it quick to guess. */
const codeHash = async (code: string) => (await slow(code, "pakkiboli-record-key-v1", 32)).toString("hex");

/** Digits only. People type spaces, dashes, or numerals from their own script. */
export function cleanCode(typed: string): string | null {
  const digits = [...typed].map((ch) => {
    const zero = [0x30, 0x966, 0x9e6, 0xa66, 0xae6, 0xb66, 0xbe6, 0xc66, 0xce6, 0xd66].find((z) => ch.codePointAt(0)! >= z && ch.codePointAt(0)! <= z + 9);
    return zero === undefined ? (/[\s-]/.test(ch) ? "" : "x") : String(ch.codePointAt(0)! - zero);
  }).join("");
  return /^\d{12}$/.test(digits) ? digits : null;
}

/** Gives the worker a new secret number. The old number and every other signed-in phone stop working. */
export async function newKey(db: Db, workerId: string, keepSession: string): Promise<string> {
  const code = Array.from({ length: 12 }, () => randomInt(10)).join("");
  const hash = await codeHash(code);
  await db.tx(async (q) => {
    await q.query("insert into record_key(worker_id, code_hash) values($1,$2) on conflict(worker_id) do update set code_hash=$2, created_at=now()", [workerId, hash]);
    await q.query("delete from session where worker_id=$1", [workerId]);
    await q.query("update worker set token_hash=$1 where id=$2", [keepSession, workerId]);
  });
  return code;
}

export async function openWithKey(q: Queryable, code: string, tokenHash: string): Promise<string | null> {
  const { rows } = await q.query<{ worker_id: string }>("select worker_id from record_key where code_hash=$1", [await codeHash(code)]);
  if (!rows[0]) return null;
  await q.query("insert into session(token_hash, worker_id) values($1,$2)", [tokenHash, rows[0].worker_id]);
  return rows[0].worker_id;
}
