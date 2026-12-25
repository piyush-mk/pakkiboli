import { NextResponse } from "next/server";
import { DraftGone, takeTurn, type TurnResult } from "@/lib/engine";
import { speak } from "@/lib/sarvam";
import { appState, HttpError, requireWorker, route, sameSite } from "@/lib/server";
import { spend } from "@/lib/limits";
import { MAX_SECONDS, wavDurationMs } from "@/lib/wav";

export const maxDuration = 60;
const MAX_BYTES = 3_000_000;
const TURNS_PER_DAY = 120;

export const POST = route(async (d, req: Request) => {
  await sameSite();
  const w = await requireWorker(d);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) throw new HttpError(413, "too_long");
  const form = await req.formData().catch(() => null);
  const file = form?.get("audio");
  if (!(file instanceof File) || file.size > MAX_BYTES) throw new HttpError(400, "no_audio");
  const wav = Buffer.from(await file.arrayBuffer());
  let ms: number;
  try {
    ms = wavDurationMs(wav);
  } catch {
    throw new HttpError(400, "no_audio");
  }
  if (ms < 300) throw new HttpError(400, "too_short");
  if (ms > MAX_SECONDS * 1000 + 500) throw new HttpError(413, "too_long");
  const { rows } = await d.query<{ n: number }>("select count(*)::int as n from clip where worker_id=$1 and created_at > now() - interval '1 day'", [w.id]);
  if ((rows[0]?.n ?? 0) >= TURNS_PER_DAY) throw new HttpError(429, "daily_limit");

  await spend(d, "turns");

  const date = form?.get("date");
  let turn: TurnResult;
  try {
    turn = await takeTurn(d, w, wav, { date: typeof date === "string" ? date : undefined });
  } catch (e) {
    if (e instanceof DraftGone) throw new HttpError(409, "changed");
    throw e;
  }
  // The reply is on screen too, so a failed voice must not lose the turn.
  const audio = await speak(turn.say, w.lang).catch(() => null);
  return NextResponse.json({ outcome: turn.outcome, heard: turn.heard, say: turn.say, audio, state: await appState(d, w) });
});

