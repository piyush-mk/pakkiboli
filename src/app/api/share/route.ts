import { NextResponse } from "next/server";
import { z } from "zod";
import { HttpError, requireWorker, route, sameSite } from "@/lib/server";
import { createShare } from "@/lib/shares";

const Body = z.object({ kind: z.enum(["contractor", "case"]), withAudio: z.boolean().default(false), name: z.string().trim().min(1).max(80) });
const PER_DAY = 40;

export const POST = route(async (d, req: Request) => {
  await sameSite();
  const w = await requireWorker(d);
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) throw new HttpError(400, "check_details");
  const { rows } = await d.query<{ n: number }>("select count(*)::int as n from share where job_id=$1 and created_at > now() - interval '1 day'", [w.jobId]);
  if ((rows[0]?.n ?? 0) >= PER_DAY) throw new HttpError(429, "daily_limit");
  await d.query("update worker set name=$1 where id=$2", [b.data.name, w.id]);
  // The contractor's link never carries audio, whatever is asked for.
  const token = await createShare(d, w.jobId, b.data.kind, b.data.kind === "case" && b.data.withAudio);
  return NextResponse.json({ path: `/${b.data.kind === "case" ? "record" : "c"}/${token}` });
});
