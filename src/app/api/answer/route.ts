import { NextResponse } from "next/server";
import { z } from "zod";
import { HttpError, route, sameSite } from "@/lib/server";
import { answerDay, forContractor, openShare, readShared } from "@/lib/shares";
import { LANGS } from "@/lib/types";

const Facts = z.object({
  day: z.enum(["full", "half", "none", "unsaid"]),
  overtimeHours: z.number().min(0).max(12).multipleOf(0.5),
  paidPaise: z.number().int().min(0).max(10_000_000),
  advancePaise: z.number().int().min(0).max(10_000_000),
});
const Body = z.object({ token: z.string(), lang: z.enum(LANGS), answers: z.array(z.object({ dayEventId: z.string().uuid(), theirs: Facts.nullable() })).min(1).max(62) });

/** The contractor's answers. The link is the only key, so it can answer days and nothing else. */
export const POST = route(async (d, req: Request) => {
  await sameSite();
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) throw new HttpError(400, "check_details");
  const o = await openShare(d, b.data.token, "contractor");
  for (const a of b.data.answers) await answerDay(d, o, a.dayEventId, a.theirs);
  return NextResponse.json(forContractor(await readShared(d, o, b.data.lang)));
});
