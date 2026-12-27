import { createHmac } from "node:crypto";
import { indiaDate } from "./dates";
import type { Queryable } from "./db";
import { HttpError } from "./http-error";

/** Most uses in one day across everyone, so a public link can't run up the Sarvam bill. */
const DAILY = { turns: 1500, starts: 400, starts_per_visitor: 40, keys_per_worker: 10, papers: 200, papers_per_worker: 12, opens: 2000, opens_per_visitor: 30, crew: 500, crew_per_visitor: 40 };

export async function spend(q: Queryable, what: keyof typeof DAILY, who = "", now = new Date()): Promise<void> {
  const { rows } = await q.query<{ n: number }>(
    "insert into used(day, what, n) values($1,$2,1) on conflict(day, what) do update set n = used.n + 1 returning n",
    [indiaDate(now), who ? `${what}:${who}` : what],
  );
  if ((rows[0]?.n ?? 0) > DAILY[what]) throw new HttpError(429, "daily_limit");
}

/** Tells visitors apart without storing their address. Mobile networks share addresses, so its limit is generous. */
export function visitor(req: Request, now = new Date()): string {
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  return createHmac("sha256", process.env.SARVAM_API_KEY ?? "local").update(`${indiaDate(now)}|${ip}`).digest("base64url").slice(0, 22);
}
