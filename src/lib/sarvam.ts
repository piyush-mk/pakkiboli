import type { Lang } from "./types";

const BASE = "https://api.sarvam.ai";

export class SarvamError extends Error {
  constructor(readonly status: number, readonly service: string, detail: string) {
    super(`${service} failed (${status}): ${detail}`);
  }
}

async function call<T>(service: string, path: string, init: { body?: () => BodyInit; json?: boolean }, timeoutMs: number): Promise<T> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new Error("SARVAM_API_KEY is not set");
  for (let attempt = 0; ; attempt++) {
    let status = 0;
    let detail = "";
    try {
      const res = await fetch(BASE + path, {
        method: init.body ? "POST" : "GET",
        headers: { "api-subscription-key": key, ...(init.json ? { "content-type": "application/json" } : {}) },
        body: init.body?.(),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return (await res.json()) as T;
      status = res.status;
      detail = (await res.text()).slice(0, 300);
    } catch (e) {
      detail = e instanceof Error ? e.name : "network error";
    }
    // Busy or unreachable is worth one more try. Bad requests and empty balances are not.
    if (attempt >= 1 || ![0, 429, 500, 502, 503, 504].includes(status)) throw new SarvamError(status, service, detail);
    await new Promise((r) => setTimeout(r, 700));
  }
}

export interface Word { text: string; start: number; end: number }
export interface Transcript { text: string; words: Word[] }

export async function transcribe(wav: Buffer, lang: Lang, keyterms: string[] = []): Promise<Transcript> {
  const r = await call<{ transcript?: string; words?: Word[] }>("speech-to-text", "/speech-to-text", {
    body: () => {
      const f = new FormData();
      f.set("file", new Blob([new Uint8Array(wav)], { type: "audio/wav" }), "speech.wav");
      f.set("model", "saaras:v4");
      f.set("mode", "transcribe");
      f.set("language_code", `${lang}-IN`);
      f.set("timestamp_granularity", "word");
      const terms = keyterms.map((t) => t.trim().slice(0, 64)).filter(Boolean).slice(0, 50);
      if (terms.length) f.set("keyterms", JSON.stringify(terms));
      return f;
    },
  }, 20_000);
  return { text: (r.transcript ?? "").trim(), words: r.words ?? [] };
}

export async function convertScript(text: string, from: Lang, to: Lang): Promise<string> {
  const r = await call<{ transliterated_text?: string }>("transliterate", "/transliterate", {
    json: true,
    body: () => JSON.stringify({ input: text, source_language_code: `${from}-IN`, target_language_code: `${to}-IN` }),
  }, 8_000);
  if (!r.transliterated_text) throw new SarvamError(200, "transliterate", "nothing returned");
  return r.transliterated_text;
}

const VOICE: Record<Lang, string> = {
  hi: "roopa_hi_conversational",
  od: "ipsita_or_customer",
  bn: "roopa_bn_conversational",
  te: "pooja_te_conversation",
  mr: "ishita_mr_conversational",
  ta: "thenmozhi_ta_customer",
  kn: "spoorthi_kn_customer",
  ml: "anagha_ml_companion",
  gu: "pooja_gu_conversational",
  pa: "anand_pa_conversation",
  en: "simran_en_customer",
};

/** Returns base64 WAV. */
export async function speak(text: string, lang: Lang, voice = VOICE[lang]): Promise<string> {
  const r = await call<{ audios: string[] }>("text-to-speech", "/text-to-speech", {
    json: true,
    body: () => JSON.stringify({ text, language_code: `${lang}-IN`, model: process.env.TTS_MODEL, speaker: voice }),
  }, 20_000);
  if (!r.audios?.[0]) throw new SarvamError(200, "text-to-speech", "no audio returned");
  return r.audios[0];
}

async function chatOnce(model: string, effort: string, system: string, user: string, name: string, schema: object): Promise<unknown> {
  const r = await call<{ choices: { message: { content: string | null } }[] }>("chat", "/v2/chat/completions", {
    json: true,
    body: () =>
      JSON.stringify({
        model,
        reasoning_effort: effort,
        temperature: 0,
        max_tokens: 4000,
        messages: [{ role: "system", content: system }, { role: "user", content: user }],
        response_format: { type: "json_schema", json_schema: { name, strict: true, schema } },
      }),
  }, 30_000);
  const text = r.choices[0]?.message.content;
  try {
    return JSON.parse(text ?? "");
  } catch {
    throw new SarvamError(502, "chat", "reply was not JSON");
  }
}

/**
 * Uses Sarvam 105B. It now and then returns valid but empty JSON, so `check` must accept the reply.
 * After two tries, or if it is busy, a second model answers.
 */
export async function chatJson<T>(system: string, user: string, name: string, schema: object, check: (x: unknown) => T): Promise<T> {
  const effort = process.env.PAKKIBOLI_REASONING ?? "low";
  const tries = [["sarvam-105b", effort], ["sarvam-105b", effort], ["gemma4", "none"]] as const;
  let last: unknown;
  for (const [i, [model, e]] of tries.entries()) {
    if (i === 1 && last instanceof SarvamError && last.status === 429) continue;
    try {
      return check(await chatOnce(model, e, system, user, name, schema));
    } catch (err) {
      if (err instanceof SarvamError && [400, 401, 402, 403, 422].includes(err.status)) throw err;
      last = err;
    }
  }
  throw last instanceof SarvamError ? last : new SarvamError(502, "chat", "no usable reply");
}

export async function choose<K extends string>(state: object, instructions: string, criteria: Record<K, string>): Promise<{ choice: K; p: number }> {
  const r = await call<{ answers: { q: { choice: K; probabilities: Record<K, number> } } }>("decision", "/v2/systemone", {
    json: true,
    body: () => JSON.stringify({ model: "sarvam-prism", state, questions: { q: { type: "choice", instructions, criteria } } }),
  }, 15_000);
  const a = r.answers.q;
  return { choice: a.choice, p: a.probabilities[a.choice] };
}

/** Dictate and Document AI use the standard code for Odia, unlike the speech APIs. */
const standard = (l: Lang) => (l === "od" ? "or-IN" : `${l}-IN`);

/** A spoken account as clean text: no fillers, and "ten, no, twelve" becomes twelve. */
export async function dictate(wav: Buffer, lang: Lang, names: string[]): Promise<{ text: string; transcript: string }> {
  const r = await call<{ text: string; transcript: string }>("dictate", "/v2/dictate", {
    body: () => {
      const f = new FormData();
      f.set("file", new Blob([new Uint8Array(wav)], { type: "audio/wav" }), "speech.wav");
      f.set("language_code", standard(lang));
      f.set("style", JSON.stringify({ rules: "Keep every fact, name, date and amount exactly as spoken. Keep the first person. Do not summarise, soften or add anything." }));
      const words = names.map((n) => n.trim().slice(0, 64)).filter(Boolean);
      if (words.length) f.set("vocabulary", JSON.stringify(words.map((word) => ({ word }))));
      return f;
    },
  }, 25_000);
  return { text: (r.text ?? "").trim(), transcript: (r.transcript ?? "").trim() };
}

export async function translate(text: string, from: Lang, to: Lang): Promise<string> {
  const r = await call<{ translated_text?: string }>("translate", "/translate", {
    json: true,
    body: () => JSON.stringify({ input: text.slice(0, 2000), source_language_code: `${from}-IN`, target_language_code: `${to}-IN`, model: "sarvam-translate:v1" }),
  }, 15_000);
  if (!r.translated_text?.trim()) throw new SarvamError(200, "translate", "nothing returned");
  return r.translated_text.trim();
}

/** Starts reading a photo with Document AI. The answer is fetched later with `readPage`. */
export async function startPage(photo: Buffer, mime: string, lang: Lang, schema: object): Promise<string> {
  const r = await call<{ job_id?: string }>("document", "/doc-ai/v1/job/extract", {
    body: () => {
      const f = new FormData();
      f.set("file", new Blob([new Uint8Array(photo)], { type: mime }), mime === "image/png" ? "page.png" : "page.jpg");
      f.set("schema", JSON.stringify(schema));
      f.set("language", standard(lang));
      return f;
    },
  }, 30_000);
  if (!r.job_id) throw new SarvamError(200, "document", "no job");
  return r.job_id;
}

/** Null while the page is still being read. */
export async function readPage(job: string): Promise<{ result: unknown } | { failed: true } | null> {
  const { status } = await call<{ status: string }>("document", `/doc-ai/v1/job/${encodeURIComponent(job)}/status`, {}, 10_000);
  if (status === "failed" || status === "rejected") return { failed: true };
  if (status !== "completed" && status !== "partially_completed") return null;
  return { result: (await call<{ result: unknown }>("document", `/doc-ai/v1/job/${encodeURIComponent(job)}/results`, {}, 10_000)).result };
}
