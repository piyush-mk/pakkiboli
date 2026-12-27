import { NextResponse } from "next/server";
import { indiaDate } from "@/lib/dates";
import { readEvents } from "@/lib/db";
import { loadDraft, nextStep, terms } from "@/lib/engine";
import { PHRASES, readBack, rupees } from "@/lib/phrases";
import { appState, HttpError, requireWorker, route, sameSite } from "@/lib/server";
import { isLang } from "@/lib/types";

export const POST = route(async (d, req: Request) => {
  await sameSite();
  const w = await requireWorker(d);
  const { lang } = (await req.json().catch(() => ({}))) as { lang?: unknown };
  if (!isLang(lang)) throw new HttpError(400, "check_details");
  await d.query("update worker set lang=$1 where id=$2", [lang, w.id]);
  // An open question is asked again in the new language.
  const draft = await loadDraft(d, w.jobId, new Date());
  if (draft) {
    const today = indiaDate();
    const said =
      draft.said === PHRASES[w.lang].askChange ? PHRASES[lang].askChange
      : draft.said === PHRASES[w.lang].askAmount ? PHRASES[lang].askAmount
      : draft.topUp ? PHRASES[lang].askMore(rupees(draft.topUp.old), rupees(draft.topUp.now))
      : draft.stage === "confirming" ? readBack(draft.entries, today, lang, draft.replacing)
      : nextStep(draft.entries, [], today, lang, terms(await readEvents(d, w.jobId)), draft.entries).said;
    const { id, ...state } = draft;
    await d.query("update draft set state=$1 where job_id=$2 and id=$3", [JSON.stringify({ ...state, said }), w.jobId, id]);
  }
  return NextResponse.json(await appState(d, { ...w, lang }));
});
