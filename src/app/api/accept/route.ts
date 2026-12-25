import { NextResponse } from "next/server";
import { z } from "zod";
import { appState, HttpError, requireWorker, route, sameSite } from "@/lib/server";
import { acceptTheirs } from "@/lib/shares";

export const POST = route(async (d, req: Request) => {
  await sameSite();
  const w = await requireWorker(d);
  const b = z.object({ dayEventId: z.string().uuid() }).safeParse(await req.json().catch(() => null));
  if (!b.success) throw new HttpError(400, "check_details");
  await acceptTheirs(d, w.jobId, w.lang, b.data.dayEventId);
  return NextResponse.json(await appState(d, w));
});
