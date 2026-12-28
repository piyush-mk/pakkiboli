import { NextResponse } from "next/server";
import { z } from "zod";
import { readEvents } from "@/lib/db";
import { terms } from "@/lib/engine";
import { statements } from "@/lib/ledger";
import { spend } from "@/lib/limits";
import { dictate, translate } from "@/lib/sarvam";
import { appState, HttpError, requireWorker, route, sameSite } from "@/lib/server";
import { inLanguage, keepStatement, removeStatement, saveClip, trusted } from "@/lib/statements";
import { hasSpeech, MAX_SECONDS, wavDurationMs } from "@/lib/wav";

export const maxDuration = 60;
const Choice = z.union([z.object({ keep: z.string().uuid() }), z.object({ remove: z.string().uuid() }), z.object({ check: z.string().uuid() })]);

/**
 * A recording comes back as text to check. A second call keeps it, takes an old one off the record,
 * or shows the English a helpline would read, turned back into the worker's language by Sarvam Translate.
 */
export const POST = route(async (d, req: Request) => {
  await sameSite();
  const w = await requireWorker(d);
  if (req.headers.get("content-type")?.startsWith("application/json")) {
    const b = Choice.safeParse(await req.json().catch(() => null));
    if (!b.success) throw new HttpError(400, "check_details");
    if ("check" in b.data) {
      const id = b.data.check;
      const s = statements(await readEvents(d, w.jobId)).find((x) => x.id === id);
      if (!s) throw new HttpError(409, "changed");
      await spend(d, "turns");
      const english = await inLanguage(d, s, "en");
      if (!english) throw new HttpError(503, "busy");
      return NextResponse.json({ english, back: await translate(english, "en", w.lang) });
    }
    if (!("keep" in b.data ? await keepStatement(d, w, b.data.keep) : await removeStatement(d, w, b.data.remove))) throw new HttpError(409, "changed");
    return NextResponse.json(await appState(d, w));
  }
  if (Number(req.headers.get("content-length") ?? 0) > 3_000_000) throw new HttpError(413, "too_long");
  const file = (await req.formData().catch(() => null))?.get("audio");
  if (!(file instanceof File) || file.size > 3_000_000) throw new HttpError(400, "no_audio");
  const wav = Buffer.from(await file.arrayBuffer());
  let ms: number;
  try {
    ms = wavDurationMs(wav);
  } catch {
    throw new HttpError(400, "no_audio");
  }
  if (ms > MAX_SECONDS * 1000 + 500) throw new HttpError(413, "too_long");
  if (ms < 1000 || !hasSpeech(wav)) throw new HttpError(400, "too_short");
  await spend(d, "turns");
  const job = terms(await readEvents(d, w.jobId));
  const text = trusted(await dictate(wav, w.lang, [job.contractorName, job.site ?? ""]));
  if (!text) throw new HttpError(400, "no_audio");
  return NextResponse.json({ clipId: await saveClip(d, w, wav, ms, text), text });
});
