import { z } from "zod";
import { HttpError, requireWorker, route } from "@/lib/server";

/** The worker's own photo of the page a day was read from. */
export const GET = route(async (d, _req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const w = await requireWorker(d);
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) throw new HttpError(404, "not_found");
  const { rows } = await d.query<{ bytes: Uint8Array; mime: string }>("select bytes, mime from paper where id=$1 and worker_id=$2", [id, w.id]);
  if (!rows[0]) throw new HttpError(404, "not_found");
  return new Response(new Uint8Array(rows[0].bytes), { headers: { "content-type": rows[0].mime, "cache-control": "private, no-store", "x-content-type-options": "nosniff" } });
});
