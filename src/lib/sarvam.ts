import type { Lang } from "./types";

const BASE = "https://api.sarvam.ai";

export class SarvamError extends Error {
  constructor(readonly status: number, readonly service: string, detail: string) {
    super(`${service} failed (${status}): ${detail}`);
  }
}

async function call<T>(service: string, path: string, init: { body: () => BodyInit; json?: boolean }, timeoutMs: number): Promise<T> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new Error("SARVAM_API_KEY is not set");
  for (let attempt = 0; ; attempt++) {
    let status = 0;
    let detail = "";
    try {
      const res = await fetch(BASE + path, {
        method: "POST",
        headers: { "api-subscription-key": key, ...(init.json ? { "content-type": "application/json" } : {}) },
        body: init.body(),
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
