import { randomUUID } from "node:crypto";
import { GENESIS, hashEvent } from "./ledger";
import type { EventBody, LedgerEvent } from "./types";

export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}
export interface Db extends Queryable {
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
}

const SCHEMA = `
create table if not exists worker (
  id uuid primary key, token_hash text not null unique, lang text not null,
  consent_at timestamptz not null, created_at timestamptz not null default now());
create table if not exists job (
  id uuid primary key, worker_id uuid not null unique references worker(id), created_at timestamptz not null default now());
create table if not exists clip (
  id uuid primary key, worker_id uuid not null references worker(id), sha256 text not null, bytes bytea not null,
  duration_ms int not null, transcript text, created_at timestamptz not null default now());
create index if not exists clip_worker on clip(worker_id, created_at);
create table if not exists draft (
  job_id uuid primary key references job(id), id uuid not null, state text not null, updated_at timestamptz not null default now());
create table if not exists event (
  id uuid primary key, job_id uuid not null references job(id), seq int not null, created_at text not null,
  body text not null, prev_hash text not null, hash text not null, unique(job_id, seq));
create or replace function event_is_append_only() returns trigger language plpgsql as $$
  begin raise exception 'ledger events cannot be changed'; end $$;
create or replace trigger event_no_change before update or delete on event
  for each row execute function event_is_append_only();
`;

async function open(): Promise<Db> {
  if (process.env.DATABASE_URL) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
    await pool.query(SCHEMA);
    return {
      query: async (sql, params) => ({ rows: (await pool.query(sql, params as unknown[])).rows as never[] }),
      async tx(fn) {
        const c = await pool.connect();
        try {
          await c.query("begin");
          const out = await fn({ query: async (sql, params) => ({ rows: (await c.query(sql, params as unknown[])).rows as never[] }) });
          await c.query("commit");
          return out;
        } catch (e) {
          await c.query("rollback").catch(() => {});
          throw e;
        } finally {
          c.release();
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
