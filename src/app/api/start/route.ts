import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { appendEvent } from "@/lib/db";
import { appState, currentWorker, HttpError, newSession, route, sameSite } from "@/lib/server";
import { spend, visitor } from "@/lib/limits";
import { LANGS } from "@/lib/types";

const Body = z.object({
  lang: z.enum(LANGS),
  consent: z.literal(true),
  contractorName: z.string().trim().min(1).max(80),
  contractorPhone: z.string().trim().regex(/^[6-9]\d{9}$/).nullable(),
  site: z.string().trim().max(120).nullable(),
  rateRupees: z.number().int().min(1).max(20_000),
  overtimeRupees: z.number().int().min(1).max(5_000).nullable(),
});

export const POST = route(async (d, req: Request) => {
  await sameSite();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, "check_details");
  if (await currentWorker(d)) throw new HttpError(409, "already_started");
  await spend(d, "starts");
  await spend(d, "starts_per_visitor", visitor(req));
  const b = parsed.data;
  const session = await newSession();
  const jobId = randomUUID();
  await d.tx(async (q) => {
    await q.query("insert into worker(id, token_hash, lang, consent_at) values($1,$2,$3,now())", [session.id, session.tokenHash, b.lang]);
    await q.query("insert into job(id, worker_id) values($1,$2)", [jobId, session.id]);
    await appendEvent(q, jobId, {
      type: "job_created", contractorName: b.contractorName, contractorPhone: b.contractorPhone, site: b.site || null,
      ratePaise: b.rateRupees * 100, overtimePaisePerHour: b.overtimeRupees === null ? null : b.overtimeRupees * 100,
    });
  });
  await session.set();
  return NextResponse.json(await appState(d, { id: session.id, lang: b.lang, jobId }));
});
