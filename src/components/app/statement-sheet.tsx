"use client";

import { Check, Mic, Square, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatDate } from "@/lib/dates";
import { errorText, type Copy } from "@/lib/i18n";
import { PHRASES } from "@/lib/phrases";
import { startRecording, type Recording } from "@/lib/recorder";
import type { AppState } from "@/lib/server";
import { ClipButton } from "./record-tools";
import { useWide } from "./use-wide";

const LIMIT_MS = 29_000;

/** The worker tells what happened, checks the text, and keeps it on their record. */
export function StatementSheet({ open, state, copy: c, onClose, onState }: { open: boolean; state: AppState; copy: Copy; onClose: () => void; onState: (s: AppState) => void }) {
  const wide = useWide();
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={wide ? "right" : "bottom"} className={`gap-0 overflow-y-auto px-5 pb-6 ${wide ? "w-full sm:max-w-md" : "max-h-[88dvh] rounded-t-2xl"}`}>
        <SheetHeader className="px-0 pt-5 pr-10">
          <SheetTitle className="text-2xl">{c.sayWhat}</SheetTitle>
          <SheetDescription className="text-lg text-foreground">{c.sayWhatHelp}</SheetDescription>
        </SheetHeader>
        {open && <Body state={state} copy={c} onState={onState} />}
      </SheetContent>
    </Sheet>
  );
}

function Body({ state, copy: c, onState }: { state: AppState; copy: Copy; onState: (s: AppState) => void }) {
  const [phase, setPhase] = useState<"idle" | "recording" | "busy">("idle");
  const [heard, setHeard] = useState<{ clipId: string; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checked, setChecked] = useState<{ id: string; english: string; back: string } | null>(null);
  const rec = useRef<Recording | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const gone = useRef(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; clearTimeout(timer.current); rec.current?.cancel(); }; }, []);

  async function send(init: RequestInit): Promise<Record<string, unknown> | null> {
    setPhase("busy");
    setError(null);
    try {
      const res = await fetch("/api/statement", { method: "POST", ...init });
      const body = await res.json();
      if (res.ok) return body;
      setError(body.error ?? "failed");
    } catch {
      setError("offline");
    } finally {
      setPhase("idle");
    }
    return null;
  }
  async function start() {
    setError(null);
    setPhase("busy");
    try {
      const r = await startRecording();
      if (gone.current) return r.cancel();
      rec.current = r;
      setPhase("recording");
      timer.current = window.setTimeout(() => void stop(), LIMIT_MS);
    } catch (e) {
      setError(e instanceof Error ? e.message : "mic");
      setPhase("idle");
    }
  }
  async function stop() {
    const r = rec.current;
    if (!r) return;
    rec.current = null;
    clearTimeout(timer.current);
    setPhase("busy");
    try {
      const form = new FormData();
      form.set("audio", await r.stop(), "speech.wav");
      const body = await send({ body: form });
      if (body) setHeard(body as { clipId: string; text: string });
    } catch {
      setError("no_audio");
      setPhase("idle");
    }
  }
  async function choose(b: { keep: string } | { remove: string }) {
    const s = await send({ headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
    if (!s) return;
    onState(s as unknown as AppState);
    if ("keep" in b) setHeard(null);
  }

  async function check(id: string) {
    const r = await send({ headers: { "content-type": "application/json" }, body: JSON.stringify({ check: id }) });
    if (r) setChecked({ id, ...(r as { english: string; back: string }) });
  }

  return (
    <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3">
      <div aria-live="polite">
        {phase === "busy" && !heard && <p className="text-lg font-semibold">{c.writing}</p>}
        {heard && <blockquote className="rounded-lg bg-muted p-4 text-xl leading-relaxed">{heard.text}</blockquote>}
      </div>
      {error && <p role="alert" className="font-semibold text-brick">{errorText(c, error)}</p>}
      {heard && phase === "idle" && <Button className="h-14 text-lg font-semibold" onClick={() => void choose({ keep: heard.clipId })}><Check className="size-5" />{c.keepIt}</Button>}
      <Button variant={heard ? "outline" : "default"} disabled={phase === "busy"} aria-pressed={phase === "recording"} className={`h-auto min-h-16 py-2 text-xl font-semibold whitespace-normal ${phase === "recording" ? "bg-brick text-background hover:bg-brick/90" : ""}`} onClick={() => void (phase === "recording" ? stop() : start())}>
        {phase === "recording" ? <Square className="size-5 fill-current" /> : <Mic className="size-6" />}{phase === "recording" ? c.tapDone : heard ? c.sayAgain : c.tapSpeak}
      </Button>
      {state.statements.length > 0 && (
        <ul className="mt-3 divide-y border-t">
          {[...state.statements].reverse().map((s) => (
            <li key={s.id} className="grid gap-2 py-4">
              <p className="text-muted-foreground">{formatDate(s.at, "full", PHRASES[state.lang].locale)}</p>
              <p className="text-lg [overflow-wrap:anywhere]">{s.text}</p>
              {checked?.id === s.id ? (
                <dl className="grid gap-1 rounded-lg bg-muted p-4 [overflow-wrap:anywhere]">
                  <dt className="text-muted-foreground">{c.inEnglish}</dt><dd lang="en" className="text-lg">{checked.english}</dd>
                  <dt className="mt-2 text-muted-foreground">{c.turnedBack}</dt><dd className="text-lg">{checked.back}</dd>
                </dl>
              ) : state.lang !== "en" && <Button variant="outline" disabled={phase !== "idle"} className="h-auto min-h-11 py-2 text-base whitespace-normal" onClick={() => void check(s.id)}>{c.checkEnglish}</Button>}
              <div className="flex items-center justify-between gap-3">
                <ClipButton url={`/api/clip/${s.clipId}`} start={null} end={null} label={c.hearWords} stopLabel={c.stopSound} />
                <Button variant="ghost" disabled={phase !== "idle"} className="h-auto min-h-11 text-base whitespace-normal text-brick" onClick={() => void choose({ remove: s.id })}><Trash2 className="size-4" />{c.takeOff}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
