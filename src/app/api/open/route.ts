import { NextResponse } from "next/server";
import { cleanCode, openWithKey } from "@/lib/record-key";
import { appState, currentWorker, HttpError, newSession, route, sameSite, workerFor } from "@/lib/server";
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
  return NextResponse.json(await appState(d, (await workerFor(d, session.tokenHash))!));
});
