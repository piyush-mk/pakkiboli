import { NextResponse } from "next/server";
import { z } from "zod";
import { addJob, JobBody } from "@/lib/jobs";
import { appState, currentWorker, HttpError, newSession, route, sameSite } from "@/lib/server";
import { spend, visitor } from "@/lib/limits";
import { LANGS } from "@/lib/types";

const Body = JobBody.extend({ lang: z.enum(LANGS), consent: z.literal(true) });

export const POST = route(async (d, req: Request) => {
  await sameSite();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, "check_details");
  if (await currentWorker(d)) throw new HttpError(409, "already_started");
  await spend(d, "starts");
  await spend(d, "starts_per_visitor", visitor(req));
  const b = parsed.data;
  const session = await newSession();
  const jobId = await d.tx(async (q) => {
    await q.query("insert into worker(id, token_hash, lang, consent_at) values($1,$2,$3,now())", [session.id, session.tokenHash, b.lang]);
    return addJob(q, session.id, b);
  });
  await session.set();
  return NextResponse.json(await appState(d, { id: session.id, lang: b.lang, jobId }));
});
