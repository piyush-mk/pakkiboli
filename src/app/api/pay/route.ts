import { NextResponse } from "next/server";
import { z } from "zod";
import { indiaDate } from "@/lib/dates";
import { appendEvent, readEvents } from "@/lib/db";
import { START, terms } from "@/lib/engine";
import { appState, HttpError, requireWorker, route, sameSite } from "@/lib/server";

const Body = z.object({
  rateRupees: z.number().int().min(1).max(20_000),
  overtimeRupees: z.number().int().min(1).max(5_000).nullable(),
  from: z.enum(["today", "start"]),
  /** Owed from before. Negative if the worker had taken extra. */
  oldRupees: z.number().int().min(-500_000).max(500_000),
});
const MAX_CHANGES = 100;

/** Changes the agreed pay or the money from before. The earlier figures stay in the ledger. */
export const POST = route(async (d, req: Request) => {
  await sameSite();
  const w = await requireWorker(d);
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "check_details");
  const b = p.data;
  await d.tx(async (q) => {
    await q.query("select id from job where id=$1 for update", [w.jobId]);
    const events = await readEvents(q, w.jobId);
    if (events.filter((e) => e.body.type === "pay_changed" || e.body.type === "old_dues").length >= MAX_CHANGES) throw new HttpError(429, "daily_limit");
    const now = terms(events);
    const ratePaise = b.rateRupees * 100;
    const overtimePaisePerHour = b.overtimeRupees === null ? null : b.overtimeRupees * 100;
    const changed = ratePaise !== now.ratePaise || overtimePaisePerHour !== now.overtimePaisePerHour;
    if (changed || (b.from === "start" && (now.rates?.length ?? 1) > 1)) await appendEvent(q, w.jobId, { type: "pay_changed", from: b.from === "today" ? indiaDate() : START, ratePaise, overtimePaisePerHour });
    if (b.oldRupees * 100 !== (now.openingPaise ?? 0)) await appendEvent(q, w.jobId, { type: "old_dues", paise: b.oldRupees * 100 });
  });
  return NextResponse.json(await appState(d, w));
});
