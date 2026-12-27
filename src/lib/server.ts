import { createHash, randomBytes, randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { indiaDate } from "./dates";
import { db, readEvents, type Db } from "./db";
import { loadDraft, terms, type Draft, type Worker } from "./engine";
import { HttpError } from "./http-error";
import { balance, verifyChain } from "./ledger";
import { shownNames } from "./names";
import { SarvamError } from "./sarvam";
import { daysWithStanding, DeadLink, Outdated, type SharedDay } from "./shares";
import type { Balance, JobTerms, Lang } from "./types";

const COOKIE = "pb_session";
const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export { HttpError };

export async function currentWorker(d: Db): Promise<Worker | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const { rows } = await d.query<{ id: string; lang: Lang; job_id: string }>(
    "select w.id, w.lang, j.id as job_id from worker w join job j on j.worker_id=w.id where w.token_hash=$1 or w.id=(select worker_id from session where token_hash=$1)", [hashToken(token)]);
  return rows[0] ? { id: rows[0].id, lang: rows[0].lang, jobId: rows[0].job_id } : null;
}

/** This phone's own session, so that it stays signed in when the others are signed out. */
export const thisSession = async (): Promise<string> => hashToken((await cookies()).get(COOKIE)?.value ?? "");

export async function requireWorker(d: Db): Promise<Worker> {
  const w = await currentWorker(d);
  if (!w) throw new HttpError(401, "signed_out");
  return w;
}

export async function newSession(): Promise<{ id: string; tokenHash: string; set: () => Promise<void> }> {
  const token = randomBytes(32).toString("base64url");
  return {
    id: randomUUID(),
    tokenHash: hashToken(token),
    set: async () => {
      (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
    },
  };
}

/** Rejects requests sent from other websites. */
export async function sameSite(): Promise<void> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin && new URL(origin).host !== (h.get("x-forwarded-host") ?? h.get("host"))) throw new HttpError(403, "bad_origin");
}

export type DayView = SharedDay;
export interface AppState { today: string; lang: Lang; job: JobTerms; days: DayView[]; balance: Balance; draft: Draft | null; intact: boolean; workerName: string | null; hasKey: boolean }

export async function appState(d: Db, w: Worker): Promise<AppState> {
  const events = await readEvents(d, w.jobId);
  const job = terms(events);
  const days = daysWithStanding(events, job);
  const { rows } = await d.query<{ name: string | null; has_key: boolean }>("select name, exists(select 1 from record_key where worker_id=worker.id) as has_key from worker where id=$1", [w.id]);
  const { contractorPhone, ratePaise, overtimePaisePerHour } = job;
  const { contractorName, site } = await shownNames(d, w.jobId, w.lang, job);
  return {
    today: indiaDate(),
    lang: w.lang,
    job: { contractorName, contractorPhone, site, ratePaise, overtimePaisePerHour },
    workerName: rows[0]?.name ?? null,
    hasKey: rows[0]?.has_key ?? false,
    days,
    balance: balance(days, job),
    draft: await loadDraft(d, w.jobId, new Date()),
    intact: verifyChain(events).ok,
  };
}

/** Wraps a route so every failure reaches the screen as a short code it knows how to explain. */
export function route<A extends unknown[]>(fn: (d: Db, ...a: A) => Promise<Response>) {
  return async (...a: A): Promise<Response> => {
    try {
      return await fn(await db(), ...a);
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.code }, { status: e.status });
      if (e instanceof DeadLink) return NextResponse.json({ error: "dead" }, { status: 410 });
      if (e instanceof Outdated) return NextResponse.json({ error: "changed" }, { status: 409 });
      if (e instanceof SarvamError) {
        console.error(e.message);
        return NextResponse.json({ error: e.status === 429 ? "busy" : "voice_down" }, { status: 503 });
      }
      console.error(e);
      return NextResponse.json({ error: "failed" }, { status: 500 });
    }
  };
}
