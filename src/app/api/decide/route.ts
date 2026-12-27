import { NextResponse } from "next/server";
import { z } from "zod";
import { commit, drop, DraftGone, loadDraft, saySaved } from "@/lib/engine";
import { indiaDate } from "@/lib/dates";
import { PHRASES } from "@/lib/phrases";
import { speak } from "@/lib/sarvam";
import { appState, HttpError, requireWorker, route, sameSite } from "@/lib/server";

const Body = z.object({ draftId: z.string().uuid(), answer: z.enum(["save", "drop"]) });

export const POST = route(async (d, req: Request) => {
  await sameSite();
  const w = await requireWorker(d);
  const b = Body.safeParse(await req.json().catch(() => null));
  if (!b.success) throw new HttpError(400, "check_details");
  const before = await loadDraft(d, w.jobId, new Date());
  const say = b.data.answer === "save" ? saySaved(before?.entries ?? [], indiaDate(), w.lang) : PHRASES[w.lang].dropped;
  if (b.data.answer === "save") {
    try {
      await commit(d, w.jobId, b.data.draftId, { method: "tap", source: null, probability: null }, new Date());
    } catch (e) {
      if (e instanceof DraftGone) throw new HttpError(409, "changed");
      throw e;
    }
  } else await drop(d, w.jobId, b.data.draftId);
  return NextResponse.json({ outcome: b.data.answer === "save" ? "saved" : "dropped", heard: null, say, audio: await speak(say, w.lang).catch(() => null), state: await appState(d, w) });
});
