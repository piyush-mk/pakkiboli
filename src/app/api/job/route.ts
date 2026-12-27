import { NextResponse } from "next/server";
import { z } from "zod";
import { addJob, JobBody } from "@/lib/jobs";
import { appState, HttpError, requireWorker, route, sameSite } from "@/lib/server";

const MAX_JOBS = 12;
const Body = z.union([z.object({ open: z.string().uuid() }), JobBody]);

/** Opens another contractor's record, or starts one. */
export const POST = route(async (d, req: Request) => {
  await sameSite();
  const w = await requireWorker(d);
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) throw new HttpError(400, "check_details");
  const data = b.data;
  let jobId: string;
  if ("open" in data) {
    const { rows } = await d.query<{ id: string }>("update worker set current_job=$1 where id=$2 and exists(select 1 from job where id=$1 and worker_id=$2) returning current_job as id", [data.open, w.id]);
    if (!rows[0]) throw new HttpError(404, "failed");
    jobId = rows[0].id;
  } else {
    jobId = await d.tx(async (q) => {
      await q.query("select id from worker where id=$1 for update", [w.id]);
      const { rows } = await q.query<{ n: number }>("select count(*)::int as n from job where worker_id=$1", [w.id]);
      if ((rows[0]?.n ?? 0) >= MAX_JOBS) throw new HttpError(409, "too_many");
      return addJob(q, w.id, data);
    });
  }
  return NextResponse.json(await appState(d, { ...w, jobId }));
});
