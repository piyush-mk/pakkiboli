import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { eraseWorker } from "@/lib/erase";
import { HttpError, requireWorker, route, sameSite } from "@/lib/server";

const Body = z.object({ confirm: z.literal(true) });

/** Deletes the worker's whole record and signs this phone out. */
export const POST = route(async (d, req: Request) => {
  await sameSite();
  const w = await requireWorker(d);
  if (!Body.safeParse(await req.json().catch(() => null)).success) throw new HttpError(400, "check_details");
  await eraseWorker(d, w.id);
  (await cookies()).delete("pb_session");
  return NextResponse.json({ ok: true });
});
