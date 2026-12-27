import { NextResponse } from "next/server";
import { z } from "zod";
import { addDays, indiaDate } from "@/lib/dates";
import { appendEvent, readEvents, type Db } from "@/lib/db";
import type { Worker } from "@/lib/engine";
import { currentDays } from "@/lib/ledger";
import { MAX_ROWS, OLDEST_DAYS, readRows } from "@/lib/paper";
import { readBack } from "@/lib/phrases";
import { readPage } from "@/lib/sarvam";
import { appState, HttpError, requireWorker, route, sameSite } from "@/lib/server";

type Ctx = { params: Promise<{ id: string }> };
const uuid = z.string().uuid();
async function mine(d: Db, w: Worker, ctx: Ctx) {
  const { id } = await ctx.params;
  if (!uuid.safeParse(id).success) throw new HttpError(404, "not_found");
  const { rows } = await d.query<{ id: string; sha256: string; reading: string; state: string; days: string | null }>("select id, sha256, reading, state, days from paper where id=$1 and worker_id=$2 and job_id=$3", [id, w.id, w.jobId]);
  if (!rows[0]) throw new HttpError(404, "not_found");
  return rows[0];
}

/** What was read, once it's ready. */
export const GET = route(async (d, _req: Request, ctx: Ctx) => {
  const w = await requireWorker(d);
  const p = await mine(d, w, ctx);
  if (p.state === "reading") {
    const page = await readPage(p.reading);
    if (!page) return NextResponse.json({ state: "reading" });
    const days = "failed" in page ? null : readRows(page.result, indiaDate());
    p.state = "failed" in page ? "paper_failed" : days ? "ready" : "not_record";
    p.days = days && JSON.stringify(days);
    await d.query("update paper set state=$1, days=$2 where id=$3 and state='reading'", [p.state, p.days, p.id]);
  }
  return NextResponse.json({ state: p.state, days: p.days ? JSON.parse(p.days) : null });
});

const money = z.number().int().min(0).max(10_000_000);
const Body = z.object({ days: z.array(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), day: z.enum(["full", "half", "none", "unsaid"]), overtimeHours: z.number().min(0).max(12).multipleOf(0.5), paidPaise: money, advancePaise: money })).min(1).max(MAX_ROWS) });

/** Writes the days the worker checked. A day already on the record is never replaced from paper. */
export const POST = route(async (d, req: Request, ctx: Ctx) => {
  await sameSite();
  const w = await requireWorker(d);
  const p = await mine(d, w, ctx);
  const b = Body.safeParse(await req.json().catch(() => null));
  const today = indiaDate();
  const real = (x: string) => { const t = new Date(`${x}T00:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === x; };
  if (!b.success || b.data.days.some((x) => !real(x.date) || x.date > today || x.date < addDays(today, -OLDEST_DAYS)) || new Set(b.data.days.map((x) => x.date)).size !== b.data.days.length) throw new HttpError(400, "check_dates");
  await d.tx(async (q) => {
    await q.query("select id from job where id=$1 for update", [w.jobId]);
    const done = await q.query("update paper set state='saved' where id=$1 and state='ready' returning id", [p.id]);
    if (!done.rows.length) throw new HttpError(409, "changed");
    const had = new Set(currentDays(await readEvents(q, w.jobId)).map((x) => x.date));
    for (const x of [...b.data.days].sort((a, z) => a.date.localeCompare(z.date))) {
      if (had.has(x.date)) continue;
      const said = readBack([{ ...x, overtimeHours: x.overtimeHours || null, paidPaise: x.paidPaise || null, advancePaise: x.advancePaise || null, unclearRupees: null, sources: {} }], today, w.lang, false);
      await appendEvent(q, w.jobId, { type: "day_logged", ...x, sources: {}, paper: { id: p.id, sha256: p.sha256 }, replaces: null, readBack: said, confirmation: { method: "tap", source: null, probability: null } });
    }
  });
  return NextResponse.json(await appState(d, w));
});
