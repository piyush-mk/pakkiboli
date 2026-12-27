import { NextResponse } from "next/server";
import { z } from "zod";
import { MAX_CREW, mapSaid, openCrew, SAID_SCHEMA, SAID_SYSTEM, saidInput, SaidReply } from "@/lib/crew";
import { spend, visitor } from "@/lib/limits";
import { quickName } from "@/lib/names";
import { chatJson, transcribe } from "@/lib/sarvam";
import { HttpError, route, sameSite } from "@/lib/server";
import { LANGS } from "@/lib/types";
import { hasSpeech, MAX_SECONDS, wavDurationMs } from "@/lib/wav";

export const maxDuration = 60;
const MAX_BYTES = 3_000_000;
const Tokens = z.array(z.string().max(64)).max(MAX_CREW);
const Lang = z.enum(LANGS);

/** Turns what the contractor said into answers to check. Nothing is saved. */
export const POST = route(async (d, req: Request) => {
  await sameSite();
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) throw new HttpError(413, "too_long");
  const form = await req.formData().catch(() => null);
  const file = form?.get("audio");
  if (!(file instanceof File) || file.size > MAX_BYTES) throw new HttpError(400, "no_audio");
  let list: unknown;
  try {
    list = JSON.parse(String(form!.get("tokens")));
  } catch {
    throw new HttpError(400, "check_details");
  }
  const tokens = Tokens.safeParse(list);
  const lang = Lang.safeParse(form!.get("lang"));
  if (!tokens.success || !lang.success) throw new HttpError(400, "check_details");
  const wav = Buffer.from(await file.arrayBuffer());
  let ms: number;
  try {
    ms = wavDurationMs(wav);
  } catch {
    throw new HttpError(400, "no_audio");
  }
  if (ms > MAX_SECONDS * 1000 + 500) throw new HttpError(413, "too_long");
  if (ms < 300 || !hasSpeech(wav)) throw new HttpError(400, "too_short");

  const crew = await openCrew(d, tokens.data);
  if (!crew.length) throw new HttpError(410, "dead");
  await spend(d, "crew_per_visitor", visitor(req));
  await spend(d, "crew");

  const names = crew.map((w) => w.workerName);
  const terms = names.flatMap((n) => (n ? [...new Set([quickName(n, lang.data), n])] : []));
  const { text } = await transcribe(wav, lang.data, terms);
  if (!text) throw new HttpError(400, "too_short");
  const said = await chatJson(SAID_SYSTEM, saidInput(names, lang.data, text), "attendance", SAID_SCHEMA, (x) => SaidReply.parse(x));
  return NextResponse.json(mapSaid(said.workers, crew, text, lang.data));
});
