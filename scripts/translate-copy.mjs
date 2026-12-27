// Drafts missing screen text with Sarvam 105B, from the English and Hindi. A native speaker should still read it.
// Usage: node --env-file=.env scripts/translate-copy.mjs en.json hi.json out-dir lang...
import fs from "node:fs";
const [, , enFile, hiFile, dir, ...langs] = process.argv;
const en = JSON.parse(fs.readFileSync(enFile, "utf8")), hi = JSON.parse(fs.readFileSync(hiFile, "utf8"));
const NAME = { od: "Odia", bn: "Bengali", te: "Telugu", mr: "Marathi", ta: "Tamil", kn: "Kannada", ml: "Malayalam", gu: "Gujarati", pa: "Punjabi (Gurmukhi)" };
const SCRIPT = { od: "Oriya", bn: "Bengali", te: "Telugu", mr: "Devanagari", ta: "Tamil", kn: "Kannada", ml: "Malayalam", gu: "Gujarati", pa: "Gurmukhi" };
const wrong = (l, k, v) => typeof v !== "string" || !v.trim() ? "empty" : !new RegExp(`\\p{Script=${SCRIPT[l]}}`, "u").test(v) ? "wrong script"
  : (en[k].match(/\{\w+\}/g) ?? []).join() !== (v.match(/\{\w+\}/g) ?? []).join() ? "placeholder" : v.length > en[k].length * 2.4 + 14 ? "too long" : /[a-z]{4,}/i.test(v.replace(/PDF|WhatsApp|Pakkiboli|\{\w+\}/g, "")) ? "English left in" : null;
async function ask(l, keys) {
  const r = await fetch("https://api.sarvam.ai/v2/chat/completions", { method: "POST", headers: { "api-subscription-key": process.env.SARVAM_API_KEY, "content-type": "application/json" }, body: JSON.stringify({
    model: "sarvam-105b", reasoning_effort: "low", temperature: 0.2, max_tokens: 6000,
    messages: [{ role: "system", content: `Translate the screen text of a phone app into everyday spoken ${NAME[l]}. The users are daily-wage building workers who may read slowly. Use short, common words that people say on a work site, polite "you" forms, and the same plain tone as the Hindi. Keep buttons short. "Contractor" is the person who gives them work (thekedar). "Record" is their account of days and wages (hisaab). "Advance" is money taken early. Keep anything in {braces} exactly. Use Western digits. Write only in ${NAME[l]} script, except PDF.` },
      { role: "user", content: JSON.stringify(Object.fromEntries(keys.map((k) => [k, { english: en[k], hindi: hi[k] }]))) }],
    response_format: { type: "json_schema", json_schema: { name: "copy", strict: true, schema: { type: "object", additionalProperties: false, required: keys, properties: Object.fromEntries(keys.map((k) => [k, { type: "string" }])) } } } }) });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
  return JSON.parse((await r.json()).choices[0].message.content);
}
await Promise.all(langs.map(async (l) => {
  const file = `${dir}/${l}.json`;
  const out = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  let left = Object.keys(en).filter((k) => !out[k]);
  for (let round = 0; left.length && round < 4; round++) {
    const size = round ? 8 : 24;
    const parts = Array.from({ length: Math.ceil(left.length / size) }, (_, i) => left.slice(i * size, (i + 1) * size));
    for (const keys of parts) {
      const got = await ask(l, keys).catch((e) => (console.log(l, String(e).slice(0, 120)), {}));
      for (const k of keys) if (!wrong(l, k, got[k])) out[k] = got[k].trim().normalize("NFC");
        else if (round === 3) console.log("STILL WRONG", l, k, wrong(l, k, got[k]), got[k]);
    }
    left = left.filter((k) => !out[k]);
  }
  fs.writeFileSync(file, JSON.stringify(Object.fromEntries(Object.keys(en).filter((k) => out[k]).map((k) => [k, out[k]])), null, 1) + "\n");
  console.log(l, Object.keys(out).length + "/" + Object.keys(en).length, left.join(" "));
}));
