import { HttpError, requireWorker, route } from "@/lib/server";

/** Only the worker who spoke can play a clip. */
export const GET = route(async (d, _req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const w = await requireWorker(d);
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id)) throw new HttpError(404, "not_found");
  const { rows } = await d.query<{ bytes: Uint8Array }>("select bytes from clip where id=$1 and worker_id=$2", [id, w.id]);
  if (!rows[0]) throw new HttpError(404, "not_found");
  return new Response(new Uint8Array(rows[0].bytes), { headers: { "content-type": "audio/wav", "cache-control": "private, max-age=3600", "x-content-type-options": "nosniff" } });
});
