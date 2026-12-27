import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { spend } from "@/lib/limits";
import { PAGE_SCHEMA } from "@/lib/paper";
import { startPage } from "@/lib/sarvam";
import { HttpError, requireWorker, route, sameSite } from "@/lib/server";

export const maxDuration = 60;
const MAX_BYTES = 4_000_000;
const kind = (b: Buffer) => (b[0] === 0xff && b[1] === 0xd8 ? "image/jpeg" : b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? "image/png" : null);

/** Takes a photo of a notebook page and starts reading it. */
export const POST = route(async (d, req: Request) => {
  await sameSite();
  const w = await requireWorker(d);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 10_000) throw new HttpError(413, "bad_photo");
  const file = (await req.formData().catch(() => null))?.get("photo");
  if (!(file instanceof File) || file.size > MAX_BYTES) throw new HttpError(400, "bad_photo");
  const photo = Buffer.from(await file.arrayBuffer());
  const mime = kind(photo);
  if (!mime) throw new HttpError(400, "bad_photo");
  await spend(d, "papers_per_worker", w.id);
  await spend(d, "papers");
  const reading = await startPage(photo, mime, w.lang, PAGE_SCHEMA);
  const id = randomUUID();
  await d.query("insert into paper(id, worker_id, job_id, sha256, mime, bytes, reading, state) values($1,$2,$3,$4,$5,$6,$7,'reading')", [id, w.id, w.jobId, createHash("sha256").update(photo).digest("hex"), mime, photo, reading]);
  return NextResponse.json({ id });
});
