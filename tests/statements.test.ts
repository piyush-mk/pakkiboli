import { randomUUID } from "node:crypto";
import { beforeEach, beforeAll, expect, test, vi } from "vitest";
import { openLocal, readEvents, type Db } from "@/lib/db";
import type { Worker } from "@/lib/engine";
import { addJob } from "@/lib/jobs";
import { statements, verifyChain } from "@/lib/ledger";
import { clipsInLedger, createShare, forContractor, openShare, readShared } from "@/lib/shares";
import { inLanguage, keepStatement, MAX_STATEMENTS, removeStatement, saveClip, trusted } from "@/lib/statements";
import { talking } from "./helpers";

let db: Db; let w: Worker;
beforeAll(async () => { db = await openLocal(); });
beforeEach(async () => {
  const id = randomUUID();
  await db.query("insert into worker(id, token_hash, lang, consent_at) values($1,$2,'od',now())", [id, randomUUID()]);
  w = { id, lang: "od", jobId: await db.tx((q) => addJob(q, id, { contractorName: "ମହେଶ", contractorPhone: null, site: null, rateRupees: 600, overtimeRupees: null })) };
});
const say = (text = "12 ଦିନର ମଜୁରି ବାକି ଅଛି") => saveClip(db, w, talking(1), 1000, text);
const all = async () => statements(await readEvents(db, w.jobId));

test("cleaned text can't bring in a number that wasn't said", () => {
  expect(trusted({ text: "12 days unpaid", transcript: "um 10 no no 12 days unpaid" })).toBe("12 days unpaid");
  expect(trusted({ text: "120 days unpaid", transcript: "12 days unpaid" })).toBe("12 days unpaid");
  expect(trusted({ text: "", transcript: "12 days" })).toBe("12 days");
});
test("kept once, with its recording, and the chain holds", async () => {
  const clip = await say();
  expect(await keepStatement(db, w, clip)).toBe(true);
  expect(await keepStatement(db, w, clip)).toBe(false);
  expect(await all()).toMatchObject([{ lang: "od", source: { clipId: clip } }]);
  expect(verifyChain(await readEvents(db, w.jobId)).ok).toBe(true);
  expect(clipsInLedger(await readEvents(db, w.jobId)).has(clip)).toBe(true);
});
test("someone else's recording can't be used", async () => {
  const clip = await say();
  expect(await keepStatement(db, { ...w, id: randomUUID() }, clip)).toBe(false);
});
test("a removed statement and its recording leave the shared record", async () => {
  const clip = await say();
  await keepStatement(db, w, clip);
  const [s] = await all();
  expect(await removeStatement(db, w, s!.id)).toBe(true);
  expect(await removeStatement(db, w, s!.id)).toBe(false);
  expect(await all()).toEqual([]);
  expect(clipsInLedger(await readEvents(db, w.jobId)).has(clip)).toBe(false);
});
test("the contractor never receives statements", async () => {
  await keepStatement(db, w, await say("ଗୋପନ କଥା"));
  const o = await openShare(db, await createShare(db, w.jobId, "contractor", false), "contractor");
  const shared = await readShared(db, o, "od");
  expect(shared.statements).toHaveLength(1);
  expect(JSON.stringify(forContractor(shared))).not.toContain("ଗୋପନ");
});
test("translated once per language, and never when it fails or isn't needed", async () => {
  await keepStatement(db, w, await say());
  const s = (await all())[0]!;
  const make = vi.fn(async () => "12 days unpaid");
  expect(await inLanguage(db, s, "od", make)).toBeNull();
  expect(await inLanguage(db, s, "en", make)).toBe("12 days unpaid");
  expect(await inLanguage(db, s, "en", make)).toBe("12 days unpaid");
  expect(make).toHaveBeenCalledTimes(1);
  expect(await inLanguage(db, s, "hi", async () => { throw new Error("down"); })).toBeNull();
});
test("there is a limit", async () => {
  for (let i = 0; i < MAX_STATEMENTS; i++) await keepStatement(db, w, await say());
  expect(await keepStatement(db, w, await say())).toBe(false);
});
