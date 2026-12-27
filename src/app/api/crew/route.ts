import { NextResponse } from "next/server";
import { z } from "zod";
import { MAX_CREW, openCrew } from "@/lib/crew";
import { HttpError, route, sameSite } from "@/lib/server";
import { LANGS } from "@/lib/types";

const Body = z.object({ tokens: z.array(z.string().max(64)).max(MAX_CREW), lang: z.enum(LANGS) });

/** Tokens travel only in the body, never in an address. */
export const POST = route(async (d, req: Request) => {
  await sameSite();
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) throw new HttpError(400, "check_details");
  return NextResponse.json({ workers: await openCrew(d, b.data.tokens) });
});
