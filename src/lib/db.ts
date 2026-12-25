import { randomUUID } from "node:crypto";
import { GENESIS, hashEvent } from "./ledger";
import { SCHEMA } from "./schema";
import type { EventBody, LedgerEvent } from "./types";

export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}
export interface Db extends Queryable {
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
}

async function open(): Promise<Db> {
  if (process.env.DATABASE_URL) {
    const { Pool } = await import("pg");
    // Tables are created by `npm run db:setup`, not here, so starting up never changes the database.
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
    // The database closes idle connections when it goes to sleep. Without this, that would crash the server.
    pool.on("error", (e) => console.warn("idle database connection closed:", e.message));
    return {
      query: async (sql, params) => ({ rows: (await pool.query(sql, params as unknown[])).rows as never[] }),
      async tx(fn) {
        const c = await pool.connect();
        let broken: Error | undefined;
        const lost = (e: Error) => { broken = e; };
        c.on("error", lost);
        try {
          await c.query("begin");
          const out = await fn({ query: async (sql, params) => ({ rows: (await c.query(sql, params as unknown[])).rows as never[] }) });
          await c.query("commit");
          return out;
        } catch (e) {
          await c.query("rollback").catch((r: Error) => { broken = r; });
          throw e;
        } finally {
          c.off("error", lost);
          c.release(broken);
        }
      },
    };
  }
  if (process.env.VERCEL) throw new Error("DATABASE_URL is required in production");
  return openLocal(process.env.PGLITE_DIR ?? ".data/pg");
}

/** Embedded Postgres for local work and tests. Pass no folder to keep it in memory. */
export async function openLocal(dir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dir) (await import("node:fs")).mkdirSync(dir, { recursive: true });
  const pg = dir ? new PGlite(dir) : new PGlite();
  await pg.exec(SCHEMA);
  return {
    query: async (sql, params) => ({ rows: (await pg.query(sql, params)).rows as never[] }),
    tx: (fn) => pg.transaction((t) => fn({ query: async (sql, params) => ({ rows: (await t.query(sql, params)).rows as never[] }) })) as Promise<never>,
  };
}

const g = globalThis as unknown as { __pakkiboliDb?: Promise<Db> };
export function db(): Promise<Db> {
  g.__pakkiboliDb ??= open().catch((e) => {
    g.__pakkiboliDb = undefined;
    throw e;
  });
  return g.__pakkiboliDb;
}

type EventRow = { id: string; seq: number; created_at: string; body: string; prev_hash: string; hash: string };

export async function readEvents(q: Queryable, jobId: string): Promise<LedgerEvent[]> {
  const { rows } = await q.query<EventRow>("select id, seq, created_at, body, prev_hash, hash from event where job_id=$1 order by seq", [jobId]);
  return rows.map((r) => ({ id: r.id, seq: r.seq, createdAt: r.created_at, body: JSON.parse(r.body) as EventBody, prevHash: r.prev_hash, hash: r.hash }));
}

/** Call inside a transaction. Locks the job so two confirmations can't take the same place in the chain. */
export async function appendEvent(q: Queryable, jobId: string, body: EventBody, now = new Date()): Promise<LedgerEvent> {
  await q.query("select id from job where id=$1 for update", [jobId]);
  const { rows } = await q.query<{ seq: number; hash: string }>("select seq, hash from event where job_id=$1 order by seq desc limit 1", [jobId]);
  const base = { id: randomUUID(), seq: (rows[0]?.seq ?? 0) + 1, createdAt: now.toISOString(), body, prevHash: rows[0]?.hash ?? GENESIS };
  const e: LedgerEvent = { ...base, hash: hashEvent(base) };
  await q.query("insert into event(id, job_id, seq, created_at, body, prev_hash, hash) values($1,$2,$3,$4,$5,$6,$7)", [
    e.id, jobId, e.seq, e.createdAt, JSON.stringify(e.body), e.prevHash, e.hash,
  ]);
  return e;
}
