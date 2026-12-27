import { randomUUID } from "node:crypto";
import { beforeAll, expect, test } from "vitest";
import { openLocal, type Db } from "@/lib/db";
import { cleanCode, newKey, openWithKey } from "@/lib/record-key";

let db: Db;
beforeAll(async () => { db = await openLocal(); });
const worker = async () => {
  const id = randomUUID();
  await db.query("insert into worker(id, token_hash, lang, consent_at) values($1,$2,'od',now())", [id, `t-${id}`]);
  return id;
};
const sessions = async (id: string) => (await db.query<{ token_hash: string }>("select token_hash from session where worker_id=$1", [id])).rows.map((r) => r.token_hash);

test("reads numbers typed with spaces, dashes or Indian numerals", () => {
  expect(cleanCode("1234 5678-9012")).toBe("123456789012");
  expect(cleanCode("୧୨୩୪ ୫୬୭୮ ୯୦୧୨")).toBe("123456789012");
  expect(cleanCode("१२३४५६७८९०१२")).toBe("123456789012");
  for (const bad of ["", "12345678901", "1234567890123", "12345678901a", "' or 1=1 --"]) expect(cleanCode(bad)).toBeNull();
});
test("the number opens that worker's record and no other", async () => {
  const [a, b] = [await worker(), await worker()];
  const [ka, kb] = [await newKey(db, a, "a1"), await newKey(db, b, "b1")];
  expect(ka).toMatch(/^\d{12}$/);
  expect(await openWithKey(db, ka, "phone-a")).toBe(a);
  expect(await openWithKey(db, kb, "phone-b")).toBe(b);
  expect(await sessions(a)).toEqual(["phone-a"]);
});
test("a wrong number opens nothing", async () => {
  expect(await openWithKey(db, "000000000000", "nobody")).toBeNull();
});
test("a new number stops the old one and signs out other phones, but not this one", async () => {
  const w = await worker();
  const old = await newKey(db, w, "first");
  await openWithKey(db, old, "second");
  const fresh = await newKey(db, w, "first");
  expect(await openWithKey(db, old, "third")).toBeNull();
  expect(await sessions(w)).toEqual([]);
  expect((await db.query<{ token_hash: string }>("select token_hash from worker where id=$1", [w])).rows[0]!.token_hash).toBe("first");
  expect(await openWithKey(db, fresh, "third")).toBe(w);
});
test("the number itself is never stored", async () => {
  const w = await worker();
  const code = await newKey(db, w, "x");
  expect(JSON.stringify((await db.query("select * from record_key where worker_id=$1", [w])).rows)).not.toContain(code);
});
