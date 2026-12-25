import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { transcribe } from "@/lib/sarvam";
import { hasSpeech, wavDurationMs } from "@/lib/wav";

function wav(seconds: number, sample: (i: number) => number = () => 0): Buffer {
  const n = Math.round(seconds * 16_000);
  const b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16_000, 24); b.writeUInt32LE(32_000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(sample(i)), 44 + i * 2);
  return b;
}
const talking = wav(1, (i) => (Math.floor(i / 3200) % 2 ? 0 : Math.sin(i * 0.12) * 6000));

describe("speech or not", () => {
  test("silence and a steady machine are not speech", () => {
    expect(hasSpeech(wav(2))).toBe(false);
    expect(hasSpeech(wav(2, () => Math.random() * 18_000 - 9_000))).toBe(false);
    expect(hasSpeech(talking)).toBe(true);
  });
  test("measures length and rejects other files", () => {
    expect(wavDurationMs(wav(1.5))).toBe(1500);
    expect(() => wavDurationMs(Buffer.from("hello ".repeat(20)))).toThrow();
  });
});

describe("transcribe", () => {
  const reply = (status: number, body: object) => new Response(JSON.stringify(body), { status });
  beforeEach(() => vi.stubEnv("SARVAM_API_KEY", "test-key"));
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  test("asks Saaras v4 for the spoken language with word timings", async () => {
    const send = vi.fn(async (_url: string, _init: RequestInit) => reply(200, { transcript: " ହଁ ", words: [{ text: "ହଁ", start: 0.1, end: 0.4 }] }));
    vi.stubGlobal("fetch", send);
    expect(await transcribe(talking, "od", ["ମହେଶ", " "])).toEqual({ text: "ହଁ", words: [{ text: "ହଁ", start: 0.1, end: 0.4 }] });
    const [url, init] = send.mock.calls[0]!;
    const form = init.body as FormData;
    expect(url).toBe("https://api.sarvam.ai/speech-to-text");
    expect([form.get("model"), form.get("language_code"), form.get("timestamp_granularity"), form.get("keyterms")]).toEqual(["saaras:v4", "od-IN", "word", '["ମହେଶ"]']);
  });
  test("tries once more when busy, but not when the balance is empty", async () => {
    const busy = vi.fn().mockResolvedValueOnce(reply(429, {})).mockResolvedValueOnce(reply(200, { transcript: "ok" }));
    vi.stubGlobal("fetch", busy);
    expect((await transcribe(talking, "hi")).text).toBe("ok");
    const empty = vi.fn(async () => reply(402, {}));
    vi.stubGlobal("fetch", empty);
    await expect(transcribe(talking, "hi")).rejects.toMatchObject({ status: 402 });
    expect(empty).toHaveBeenCalledTimes(1);
  });
});
