import { randomUUID } from "node:crypto";
import { z } from "zod";
import { appendEvent, type Queryable } from "./db";

/** What we ask about a contractor. Used for the first one and for any added later. */
export const JobBody = z.object({
  contractorName: z.string().trim().min(1).max(80),
  contractorPhone: z.string().trim().regex(/^[6-9]\d{9}$/).nullable(),
  site: z.string().trim().max(120).nullable(),
  rateRupees: z.number().int().min(1).max(20_000),
  overtimeRupees: z.number().int().min(1).max(5_000).nullable(),
});

/** Starts a ledger with this contractor and makes it the open one. */
export async function addJob(q: Queryable, workerId: string, b: z.infer<typeof JobBody>): Promise<string> {
  const id = randomUUID();
  await q.query("insert into job(id, worker_id) values($1,$2)", [id, workerId]);
  await appendEvent(q, id, {
    type: "job_created", contractorName: b.contractorName, contractorPhone: b.contractorPhone, site: b.site || null,
    ratePaise: b.rateRupees * 100, overtimePaisePerHour: b.overtimeRupees === null ? null : b.overtimeRupees * 100,
  });
  await q.query("update worker set current_job=$1 where id=$2", [id, workerId]);
  return id;
}
