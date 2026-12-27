import { randomUUID } from "node:crypto";
import { beforeAll, expect, test, vi } from "vitest";
import { openLocal, readEvents, type Db } from "@/lib/db";
import { addJob } from "@/lib/jobs";
import { terms } from "@/lib/engine";

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
const { appState, workerFor } = await import("@/lib/server");

let db: Db;
beforeAll(async () => { db = await openLocal(); });
const job = (contractorName: string, rateRupees = 600) => ({ contractorName, contractorPhone: null, site: null, rateRupees, overtimeRupees: null });

test("each contractor has a separate record, and the last one opened stays open", async () => {
  const id = randomUUID();
  await db.query("insert into worker(id, token_hash, lang, consent_at) values($1,$2,'en',now())", [id, "tok"]);
  const a = await db.tx((q) => addJob(q, id, job("Ramesh")));
  const b = await db.tx((q) => addJob(q, id, job("Suresh", 700)));
  expect((await workerFor(db, "tok"))!.jobId).toBe(b);
  await db.query("update worker set current_job=$1 where id=$2", [a, id]);
  const w = (await workerFor(db, "tok"))!;
  expect(w.jobId).toBe(a);
  const s = await appState(db, w);
  expect(s.jobs.map((j) => j.name)).toEqual(["Ramesh", "Suresh"]);
  expect(s.job.ratePaise).toBe(60_000);
  expect(terms(await readEvents(db, b)).ratePaise).toBe(70_000);
});
test("a worker from before contractors could be added still opens", async () => {
  const [id, j] = [randomUUID(), randomUUID()];
  await db.query("insert into worker(id, token_hash, lang, consent_at) values($1,'old','en',now())", [id]);
  await db.query("insert into job(id, worker_id) values($1,$2)", [j, id]);
  expect((await workerFor(db, "old"))!.jobId).toBe(j);
});
