"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { startRecording, type Recording } from "@/lib/recorder";
import type { AppState } from "@/lib/server";

export type Phase = "idle" | "starting" | "recording" | "sending";
export interface Reply { outcome: "ask" | "confirm" | "saved" | "dropped" | "balance"; heard: string | null; say: string; audio: string | null }
const LIMIT_MS = 28_000;

/** One spoken exchange at a time: record, send, play the answer. */
export function useTalk(onState: (s: AppState) => void) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [reply, setReply] = useState<Reply | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const [date, setDate] = useState<string | null>(null);
  const rec = useRef<Recording | null>(null);
  const voice = useRef<HTMLAudioElement | null>(null);
  const timers = useRef<{ limit?: number; frame?: number }>({});
  const locked = useRef(false);

  const quiet = useCallback(() => { voice.current?.pause(); voice.current = null; }, []);
  const clear = () => { clearTimeout(timers.current.limit); cancelAnimationFrame(timers.current.frame ?? 0); };
  useEffect(() => () => { clear(); rec.current?.cancel(); quiet(); }, [quiet]);

  const play = useCallback((audio: string | null) => {
    quiet();
    if (!audio) return;
    voice.current = new Audio(`data:audio/wav;base64,${audio}`);
    void voice.current.play().catch(() => {});
  }, [quiet]);

  const post = useCallback(async (url: string, init: RequestInit) => {
    setPhase("sending");
    setError(null);
    try {
      const res = await fetch(url, { method: "POST", ...init });
      const body = await res.json().catch(() => ({ error: "failed" }));
      if (!res.ok) {
        if (res.status === 401) location.reload();
        if (body.error === "changed") {
          const s = await fetch("/api/state");
          if (s.ok) onState(await s.json());
        }
        setError(body.error ?? "failed");
        return;
      }
      setReply(body);
      onState(body.state);
      play(body.audio);
      if (body.outcome === "saved" || body.outcome === "dropped") setDate(null);
    } catch {
      setError(navigator.onLine ? "failed" : "offline");
    } finally {
      setPhase("idle");
      locked.current = false;
    }
  }, [onState, play]);

  const stop = useCallback(async () => {
    const r = rec.current;
    if (!r) return;
    rec.current = null;
    clear();
    setPhase("sending");
    try {
      const form = new FormData();
      form.set("audio", await r.stop(), "speech.wav");
      if (date) form.set("date", date);
      await post("/api/turn", { body: form });
    } catch (e) {
      setError(e instanceof Error ? e.message : "no_audio");
      setPhase("idle");
      locked.current = false;
    }
  }, [date, post]);

  const start = useCallback(async () => {
    if (locked.current) return;
    locked.current = true;
    quiet();
    setError(null);
    setPhase("starting");
    try {
      const r = await startRecording();
      rec.current = r;
      setPhase("recording");
      navigator.vibrate?.(30);
      timers.current.limit = window.setTimeout(() => void stop(), LIMIT_MS);
      const tick = () => { if (rec.current) { setLevel(rec.current.level()); timers.current.frame = requestAnimationFrame(tick); } };
      tick();
    } catch (e) {
      setError(e instanceof Error ? e.message : "mic");
      setPhase("idle");
      locked.current = false;
    }
  }, [quiet, stop]);

  const decide = useCallback((draftId: string, answer: "save" | "drop") => {
    if (locked.current) return;
    locked.current = true;
    quiet();
    void post("/api/decide", { headers: { "content-type": "application/json" }, body: JSON.stringify({ draftId, answer }) });
  }, [post, quiet]);

  return { phase, reply, error, level, date, setDate: (d: string | null) => { setDate(d); setReply(null); setError(null); }, start, stop, decide, play, quiet, resetReply: () => setReply(null) };
}
