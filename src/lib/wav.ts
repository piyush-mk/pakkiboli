export const MAX_SECONDS = 29;

/** Checks for 16-bit mono PCM WAV and returns its length. Throws on anything else. */
export function wavDurationMs(b: Buffer): number {
  if (b.length < 44 || b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WAVE") throw new Error("not a WAV file");
  let at = 12;
  let byteRate = 0;
  while (at + 8 <= b.length) {
    const id = b.toString("latin1", at, at + 4);
    const size = b.readUInt32LE(at + 4);
    if (id === "fmt ") {
      if (size < 16 || at + 24 > b.length) throw new Error("bad WAV header");
      if (b.readUInt16LE(at + 8) !== 1 || b.readUInt16LE(at + 10) !== 1 || b.readUInt16LE(at + 22) !== 16) throw new Error("WAV must be 16-bit mono PCM");
      byteRate = b.readUInt32LE(at + 16);
    }
    if (id === "data") {
      if (!byteRate) throw new Error("bad WAV header");
      return Math.round((Math.min(size, b.length - at - 8) / byteRate) * 1000);
    }
    at += 8 + size + (size % 2);
  }
  throw new Error("WAV has no audio");
}

/**
 * Tells speech from silence and steady noise.
 * Speech recognition can invent a word such as "yes" for an empty recording, so this runs before it.
 * `peak` is the loud part of the clip, `contrast` is how far that rises above the quiet part.
 */
export function soundLevels(b: Buffer): { peak: number; contrast: number } {
  let at = 12;
  let rate = 16_000;
  while (at + 8 <= b.length && b.toString("latin1", at, at + 4) !== "data") {
    if (b.toString("latin1", at, at + 4) === "fmt ") rate = b.readUInt32LE(at + 12);
    const size = b.readUInt32LE(at + 4);
    at += 8 + size + (size % 2);
  }
  const step = Math.max(1, Math.round(rate * 0.03));
  const frames: number[] = [];
  for (let p = at + 8; p + step * 2 <= b.length; p += step * 2) {
    let sum = 0;
    let mean = 0;
    for (let i = 0; i < step; i++) mean += b.readInt16LE(p + i * 2);
    mean /= step;
    for (let i = 0; i < step; i++) sum += (b.readInt16LE(p + i * 2) - mean) ** 2;
    frames.push(Math.sqrt(sum / step) / 32768);
  }
  if (!frames.length) return { peak: 0, contrast: 0 };
  frames.sort((x, y) => x - y);
  const q = (f: number) => frames[Math.min(frames.length - 1, Math.floor(f * frames.length))]!;
  return { peak: q(0.95), contrast: q(0.95) / Math.max(q(0.1), 1e-4) };
}

export const hasSpeech = (b: Buffer): boolean => {
  const { peak, contrast } = soundLevels(b);
  return peak >= 0.008 && contrast >= 1.6;
};
