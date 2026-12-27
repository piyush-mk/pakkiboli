import { readEvents } from "@/lib/db";
import { HttpError, route } from "@/lib/server";
import { clipsInLedger, openShare } from "@/lib/shares";

/** Plays a recording from a case file, if the worker chose to include their voice. */
export const GET = route(async (d, _req: Request, ctx: { params: Promise<{ token: string; id: string }> }) => {
  const { token, id } = await ctx.params;
  const o = await openShare(d, token, "case");
  if (!o.withAudio || !clipsInLedger(await readEvents(d, o.jobId)).has(id)) throw new HttpError(404, "not_found");
  const { rows } = await d.query<{ bytes: Uint8Array }>("select c.bytes from clip c join job j on j.worker_id=c.worker_id where c.id=$1 and j.id=$2", [id, o.jobId]);
  if (!rows[0]) throw new HttpError(404, "not_found");
  return new Response(new Uint8Array(rows[0].bytes), { headers: { "content-type": "audio/wav", "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
});
