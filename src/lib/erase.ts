import type { Db } from "./db";

const JOBS = "select id from job where worker_id=$1";
/** In this order, so that nothing is removed while something else still points at it. */
const DELETES = [
  `delete from translated where event_id in (select id from event where job_id in (${JOBS}))`,
  `delete from shown_name where job_id in (${JOBS})`,
  `delete from share where job_id in (${JOBS})`,
  `delete from draft where job_id in (${JOBS})`,
  "delete from paper where worker_id=$1",
  `delete from event where job_id in (${JOBS})`,
  "delete from clip where worker_id=$1",
  "delete from record_key where worker_id=$1",
  "delete from session where worker_id=$1",
  // Daily counters kept for this worker, such as keys_per_worker:<id>.
  "delete from used where right(what, length($1::text) + 1) = ':' || $1::text",
  "update worker set current_job=null where id=$1::uuid",
  "delete from job where worker_id=$1",
  "delete from worker where id=$1",
];

/** Removes a worker's whole record. It all goes or none of it does. */
export async function eraseWorker(db: Db, workerId: string): Promise<void> {
  await db.tx(async (q) => {
    // Lets the ledger be deleted, only until this transaction ends.
    await q.query("select set_config('pakkiboli.erasing', 'on', true)");
    for (const sql of DELETES) await q.query(sql, [workerId]);
  });
}
