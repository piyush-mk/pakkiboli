import { randomUUID } from "node:crypto";
import { beforeAll, expect, test } from "vitest";
import { appendEvent, openLocal, type Db } from "@/lib/db";
import { eraseWorker } from "@/lib/erase";
import { addJob } from "@/lib/jobs";
import { SCHEMA } from "@/lib/schema";

let db: Db;
beforeAll(async () => { db = await openLocal(); });

/** A worker with something in every table, over two contractors. */
async function seed() {
  const worker = randomUUID();
  await db.query("insert into worker(id, token_hash, lang, consent_at) values($1,$2,'en',now())", [worker, `t-${worker}`]);
  const add = (contractorName: string) => db.tx((q) => addJob(q, worker, { contractorName, contractorPhone: null, site: null, rateRupees: 600, overtimeRupees: null }));
  const jobs = [await add("Ramesh"), await add("Suresh")];
  for (const job of jobs) {
    const e = await db.tx((q) => appendEvent(q, job, { type: "old_dues", paise: 100 }));
    await db.query("insert into translated(event_id, lang, text) values($1,'hi','x')", [e.id]);
    await db.query("insert into shown_name(job_id, lang, contractor) values($1,'hi','x')", [job]);
    await db.query("insert into share(id, token_hash, job_id, kind, created_at, expires_at) values($1,$2,$3,'case',now(),now())", [randomUUID(), `s-${job}`, job]);
    await db.query("insert into draft(job_id, id, state, updated_at) values($1,$2,'{}',now())", [job, randomUUID()]);
    await db.query("insert into paper(id, worker_id, job_id, sha256, mime, bytes, reading, state) values($1,$2,$3,'h','image/jpeg',$4,'{}','new')", [randomUUID(), worker, job, new Uint8Array([1])]);
  }
  await db.query("insert into clip(id, worker_id, sha256, bytes, duration_ms) values($1,$2,'h',$3,1)", [randomUUID(), worker, new Uint8Array([1])]);
  await db.query("insert into record_key(worker_id, code_hash) values($1,$2)", [worker, `k-${worker}`]);
  await db.query("insert into session(token_hash, worker_id) values($1,$2)", [`n-${worker}`, worker]);
  await db.query("insert into used(day, what, n) values(current_date,$1,1)", [`keys_per_worker:${worker}`]);
  return { worker, jobs };
}

const TABLES = ["worker", "job", "clip", "draft", "event", "share", "shown_name", "record_key", "session", "paper", "translated", "used"];
async function counts() {
  const out: Record<string, number> = {};
  for (const t of TABLES) out[t] = (await db.query<{ n: number }>(`select count(*)::int as n from ${t}`)).rows[0]!.n;
  return out;
}

test("erasing a worker removes all of theirs and nothing of anyone else's", async () => {
  const other = await seed();
  await db.query("insert into used(day, what, n) values(current_date,'turns',3)");
  const before = await counts();
  const gone = await seed();
  await eraseWorker(db, gone.worker);
  expect(await counts()).toEqual(before);
  for (const t of ["job", "clip", "record_key", "session", "paper"]) {
    expect((await db.query(`select 1 from ${t} where worker_id=$1`, [gone.worker])).rows).toEqual([]);
  }
  expect((await db.query("select 1 from worker where id=$1", [other.worker])).rows).toHaveLength(1);
  expect((await db.query("select 1 from event where job_id=any($1::uuid[])", [other.jobs])).rows.length).toBeGreaterThan(0);
});

test("outside erasing, the ledger still refuses changes, also after the schema is applied again", async () => {
  const { jobs } = await seed();
  for (let i = 0; i < 2; i++) {
    for (const sql of SCHEMA.split(/;\s*\n(?=create|alter|drop|--)/)) await db.query(sql);
  }
  await expect(db.query("delete from event where job_id=$1", [jobs[0]])).rejects.toThrow("cannot be changed");
  await expect(db.query("update event set body='{}' where job_id=$1", [jobs[0]])).rejects.toThrow("cannot be changed");
  await expect(db.tx(async (q) => {
    await q.query("select set_config('pakkiboli.erasing','on',true)");
    await q.query("update event set body='{}' where job_id=$1", [jobs[0]]);
  })).rejects.toThrow("cannot be changed");
});
