import { NextResponse } from "next/server";
import { cleanCode, openWithKey } from "@/lib/record-key";
import { appState, currentWorker, HttpError, newSession, route, sameSite } from "@/lib/server";
import { spend, visitor } from "@/lib/limits";

/** Opens a record on this phone with the worker's secret number. */
export const POST = route(async (d, req: Request) => {
  await sameSite();
  const { code } = (await req.json().catch(() => ({}))) as { code?: unknown };
  const clean = typeof code === "string" && code.length < 60 ? cleanCode(code) : null;
  if (!clean) throw new HttpError(400, "wrong_number");
  // Opening another record would lock the worker out of the one already on this phone.
  if (await currentWorker(d)) throw new HttpError(409, "has_record");
  await spend(d, "opens_per_visitor", visitor(req));
  await spend(d, "opens");
  const session = await newSession();
  if (!(await openWithKey(d, clean, session.tokenHash))) throw new HttpError(404, "wrong_number");
  await session.set();
  const w = await d.query<{ id: string; lang: import("@/lib/types").Lang; job_id: string }>("select w.id, w.lang, j.id as job_id from worker w join job j on j.worker_id=w.id where w.id=(select worker_id from session where token_hash=$1)", [session.tokenHash]);
  const r = w.rows[0]!;
  return NextResponse.json(await appState(d, { id: r.id, lang: r.lang, jobId: r.job_id }));
});
