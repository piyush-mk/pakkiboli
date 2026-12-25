export function wav(seconds: number, rate = 16_000): Buffer {
  const n = Math.round(seconds * rate) * 2;
  const b = Buffer.alloc(44 + n);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n, 40);
  return b;
}

/** Bursts of tone with gaps, loud enough to count as someone talking. */
export function talking(seconds: number, loud = 6000, noise = 0): Buffer {
  const b = wav(seconds);
  for (let i = 0; i < (b.length - 44) / 2; i++) {
    const on = Math.floor(i / 3200) % 2 === 0;
    const n = noise ? ((Math.sin(i * 12.9898) * 43758.5453) % 1) * noise : 0;
    b.writeInt16LE(Math.round((on ? Math.sin(i * 0.12) * loud : 0) + n), 44 + i * 2);
  }
  return b;
}
