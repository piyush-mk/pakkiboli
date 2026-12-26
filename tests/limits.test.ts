import { expect, test } from "vitest";
import { openLocal } from "@/lib/db";
import { spend, visitor } from "@/lib/limits";

const from = (ip: string) => new Request("http://x", { headers: { "x-real-ip": ip } });

test("stops at the day's limit, separately for each visitor, and starts again in India's morning", async () => {
  const db = await openLocal();
  const night = new Date("2026-12-25T18:29:00Z");
  for (let i = 0; i < 40; i++) await spend(db, "starts_per_visitor", "a", night);
  await expect(spend(db, "starts_per_visitor", "a", night)).rejects.toMatchObject({ status: 429, code: "daily_limit" });
  await expect(spend(db, "starts_per_visitor", "b", night)).resolves.toBeUndefined();
  await expect(spend(db, "starts_per_visitor", "a", new Date("2026-12-25T18:31:00Z"))).resolves.toBeUndefined();
});

test("a visitor's address is never kept, and can't be followed from day to day", () => {
  const day = new Date("2026-12-25T06:00:00Z");
  expect(visitor(from("9.9.9.9"), day)).toBe(visitor(from("9.9.9.9"), day));
  expect(visitor(from("9.9.9.9"), day)).not.toBe(visitor(from("8.8.8.8"), day));
  expect(visitor(from("9.9.9.9"), day)).not.toBe(visitor(from("9.9.9.9"), new Date("2026-12-26T06:00:00Z")));
  expect(visitor(from("9.9.9.9"), day)).not.toContain("9.9.9.9");
});
