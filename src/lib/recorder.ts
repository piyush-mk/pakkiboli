/** Records from the microphone and returns 16 kHz mono WAV, which plays and seeks the same everywhere. */
export interface Recording { stop: () => Promise<Blob>; cancel: () => void; level: () => number }

export async function startRecording(): Promise<Recording> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("no_mic");
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (e) {
    throw new Error(e instanceof DOMException && e.name === "NotFoundError" ? "no_mic" : "mic");
  }
  const ctx = new AudioContext();
  const meter = ctx.createAnalyser();
  meter.fftSize = 512;
  ctx.createMediaStreamSource(stream).connect(meter);
  const buf = new Float32Array(meter.fftSize);
  const rec = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.start(500);
  const close = () => { stream.getTracks().forEach((t) => t.stop()); void ctx.close().catch(() => {}); };
  return {
    level: () => {
      meter.getFloatTimeDomainData(buf);
      return Math.min(1, Math.sqrt(buf.reduce((s, x) => s + x * x, 0) / buf.length) * 6);
    },
    cancel: () => { if (rec.state !== "inactive") rec.stop(); close(); },
    stop: async () => {
      if (rec.state !== "inactive") {
        await new Promise<void>((done) => { rec.onstop = () => done(); rec.stop(); });
      }
      try {
        const decoded = await ctx.decodeAudioData(await new Blob(chunks, { type: rec.mimeType }).arrayBuffer());
        return await toWav(decoded);
      } catch {
        throw new Error("no_audio");
      } finally {
        close();
      }
    },
  };
}

async function toWav(a: AudioBuffer, rate = 16_000): Promise<Blob> {
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(a.duration * rate)), rate);
  const src = off.createBufferSource();
  src.buffer = a;
  src.connect(off.destination);
  src.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  const v = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const put = (at: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); };
  put(0, "RIFF"); v.setUint32(4, 36 + pcm.length * 2, true); put(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, "data"); v.setUint32(40, pcm.length * 2, true);
  pcm.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  return new Blob([v], { type: "audio/wav" });
}
