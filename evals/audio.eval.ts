import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "vitest";
import { speak, transcribe } from "../src/lib/sarvam";
import { locate, toDraft, understand } from "../src/lib/understand";
import { TODAY } from "./cases";
import { UNSEEN } from "./unseen";
import { asDays, pool, show } from "./helpers";

process.loadEnvFile(".env");
const VOICES: Record<string, string> = { hi: "amit_hi_conversational", od: "ipsita_or_customer", bn: "arnab_bn_conversation", te: "kavitha_te_conversation", mr: "nilesh_mr_conversation", en: "simran_en_customer" };

/** Site noise plus the narrow, crackly sound of a cheap phone. */
export function rough(b64: string, level: number, seed = 1): Buffer {
  const b = Buffer.from(b64, "base64"); let at = 12; let rate = 22050;
  while (b.toString("latin1", at, at + 4) !== "data") { if (b.toString("latin1", at, at + 4) === "fmt ") rate = b.readUInt32LE(at + 12); at += 8 + b.readUInt32LE(at + 4); }
  const n = Math.floor((b.length - at - 8) / 2); const step = rate / 8000; const m = Math.floor(n / step);
  const out = Buffer.alloc(44 + m * 2); let r = seed, hum = 0, rms = 0;
  for (let i = 0; i < n; i++) rms += b.readInt16LE(at + 8 + i * 2) ** 2; rms = Math.sqrt(rms / n);
  for (let i = 0; i < m; i++) {
    const a = Math.floor(i * step), z = Math.min(n, Math.floor((i + 1) * step)); let v = 0; for (let k = a; k < z; k++) v += b.readInt16LE(at + 8 + k * 2); v /= Math.max(1, z - a);
    r = (r * 1103515245 + 12345) & 0x7fffffff; hum = 0.85 * hum + 0.15 * (r / 0x3fffffff - 1);
    out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v + rms * level * 2.5 * hum + rms * level * 0.4 * Math.sin((i * 2 * Math.PI * 100) / 8000)))), 44 + i * 2);
  }
  out.write("RIFF", 0); out.writeUInt32LE(36 + m * 2, 4); out.write("WAVEfmt ", 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(8000, 24); out.writeUInt32LE(16000, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write("data", 36); out.writeUInt32LE(m * 2, 40);
  return out;
}

test("unseen speech as audio, clean and rough", async () => {
  mkdirSync(".data/clips", { recursive: true });
  const jobs = UNSEEN.flatMap((c, i) => [{ c, i, kind: "clean" }, { c, i, kind: "rough" }]);
  const t0 = Date.now(); const score: Record<string, number> = { clean: 0, rough: 0 }; const log: string[] = []; let linked = 0, facts = 0;
  await pool(jobs, 6, async (j, k) => {
    await new Promise((r) => setTimeout(r, Math.max(0, t0 + k * 1100 - Date.now())));
    const want = typeof j.c.want === "string" ? j.c.want : show(j.c.want);
    try {
      const b64 = await speak(j.c.say, j.c.lang, VOICES[j.c.lang]);
      const wav = j.kind === "clean" ? Buffer.from(b64, "base64") : rough(b64, 0.35, j.i + 1);
      writeFileSync(`.data/clips/${j.i}-${j.c.lang}-${j.kind}.wav`, wav);
      const tr = await transcribe(wav, j.c.lang);
      const u = await understand(tr.text, TODAY, TODAY, null, null);
      for (const w of u.entries.flatMap((e) => [e.day_words, ...e.money.map((m) => m.words)])) { facts++; if (locate(w, tr)) linked++; }
      const got = u.intent === "log" ? show(asDays(toDraft(u, tr, { id: "x", sha256: "x" }, null))) : u.intent;
      if (got === want) score[j.kind]!++; else log.push(`[${j.c.lang} ${j.kind}] said  ${j.c.say}\n     heard ${tr.text}\n     want ${want}\n     got  ${got}`);
    } catch (e) { log.push(`[${j.c.lang} ${j.kind}] ${j.c.say}\n     ERROR ${String(e).slice(0, 180)}`); }
  });
  const msg = `UNSEEN AUDIO clean ${score.clean}/${UNSEEN.length}, rough phone ${score.rough}/${UNSEEN.length}, facts linked to audio ${linked}/${facts}\n${log.join("\n")}`;
  writeFileSync(".data/eval-audio.txt", msg); console.log(msg);
  expect(score.clean! / UNSEEN.length).toBeGreaterThanOrEqual(0.85);
}, 110_000);
