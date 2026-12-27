import { writeFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { DraftEntry } from "../src/lib/types";
import { readAnswer, toDraft, understand } from "../src/lib/understand";
import { YES_THRESHOLD } from "../src/lib/engine";
import { asDays, pool, show } from "./helpers";
import { ANSWERS, CASES, TODAY, type Day } from "./cases";

process.loadEnvFile(".env");
const only = process.env.EVAL_LANG;

const asDraft = (n: Day[]): DraftEntry[] => n.map((d) => ({ date: d.d, day: d.day === "not_said" ? null : d.day, overtimeHours: d.ot ?? null, paidPaise: d.wages ? d.wages * 100 : null, advancePaise: d.adv ? d.adv * 100 : null, unclearRupees: d.unclear ?? null, sources: {} }));

test("understands messy speech", async () => {
  const cases = CASES.filter((c) => !only || c.lang === only);
  const bad: string[] = [];
  const t0 = Date.now(); let lat = 0;
  await pool(cases, 6, async (c, i) => {
    await new Promise((r) => setTimeout(r, Math.max(0, t0 + i * 1050 - Date.now()))); // stay under 60 a minute
    const s = Date.now();
    const note = c.note ? asDraft(c.note) : null;
    const want = typeof c.want === "string" ? c.want : show(c.want);
    try {
      const u = await understand(c.say, TODAY, TODAY, note, c.asked ?? null);
      lat += Date.now() - s;
      const got = u.intent === "log" ? show(asDays(toDraft(u, { text: c.say, words: [] }, { id: "x", sha256: "x" }, note))) : u.intent;
      if (got !== want && !(want === "other" && got === "")) bad.push(`[${c.lang}] ${c.say}\n     want ${want}\n     got  ${got}`);
    } catch (e) { bad.push(`[${c.lang}] ${c.say}\n     ERROR ${String(e).slice(0, 200)}`); }
  });
  const msg = `UNDERSTAND ${cases.length - bad.length}/${cases.length}, avg ${Math.round(lat / cases.length)}ms, total ${Date.now() - t0}ms\n${bad.join("\n")}\n`;
  writeFileSync(".data/eval-text.txt", msg); console.log(msg);
  expect(bad.length).toBeLessThanOrEqual(Math.floor(cases.length * 0.05));
}, 110_000);

test("reads yes and no", async () => {
  const rows = await pool(ANSWERS, 6, async (a) => ({ ...a, ...(await readAnswer(a.asked, a.said)) }));
  const falseYes = rows.filter((r) => r.want !== "yes" && r.answer === "yes" && r.p >= YES_THRESHOLD);
  const saved = rows.filter((r) => r.want === "yes" && r.answer === "yes" && r.p >= YES_THRESHOLD).length;
  console.log(`ANSWERS right ${rows.filter((r) => r.answer === r.want).length}/${rows.length}, yes accepted ${saved}/${rows.filter((r) => r.want === "yes").length}, WRONG YES ${falseYes.length}\n` + rows.filter((r) => r.answer !== r.want || (r.want === "yes" && r.p < YES_THRESHOLD)).map((r) => `  "${r.said}" want ${r.want} got ${r.answer} ${r.p.toFixed(2)}`).join("\n"));
  expect(falseYes).toEqual([]);
}, 60_000);
