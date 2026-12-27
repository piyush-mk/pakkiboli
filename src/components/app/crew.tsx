"use client";

import { Check, Mic, Square, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { CrewWorker, SaidItem, SaidResult } from "@/lib/crew";
import { COPY, errorText } from "@/lib/i18n";
import { quickName } from "@/lib/names";
import { startRecording, type Recording } from "@/lib/recorder";
import type { Lang } from "@/lib/types";
import { factLine } from "./facts";
import { Settings } from "./settings";

const KEY = "pb_crew";
const MAX = 30;
const LIMIT_MS = 29_000;

interface Kept { token: string; name: string }

/** The links this phone has opened. There are no accounts, so this list is all there is. */
function kept(): Kept[] {
  try {
    const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(x) ? x.filter((k): k is Kept => typeof k?.token === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}
function keep(list: Kept[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  } catch {
    // Storage is off or full. The link itself still works.
  }
}
export const rememberWorker = (token: string, name: string) => keep([{ token, name }, ...kept().filter((k) => k.token !== token)]);
const forgetTokens = (tokens: string[]) => keep(kept().filter((k) => !tokens.includes(k.token)));

export function Crew({ lang: first }: { lang: Lang }) {
  const [lang, setLang] = useState(first);
  const [workers, setWorkers] = useState<CrewWorker[] | null>(null);
  const [said, setSaid] = useState<SaidResult | null>(null);
  const [phase, setPhase] = useState<"idle" | "recording" | "busy">("idle");
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recording | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const gone = useRef(false);
  const c = COPY[lang];
  useEffect(() => { document.documentElement.lang = lang === "od" ? "or" : lang; }, [lang]);
  useEffect(() => { gone.current = false; return () => { gone.current = true; clearTimeout(timer.current); rec.current?.cancel(); }; }, []);

  const load = useCallback(async () => {
    const tokens = kept().map((k) => k.token);
    if (!tokens.length) return setWorkers([]);
    try {
      const res = await fetch("/api/crew", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tokens, lang: first }) });
      const body = await res.json();
      if (!res.ok) return setError(body.error ?? "failed");
      const list = body.workers as CrewWorker[];
      const open = new Set(list.flatMap((w) => [w.token, ...w.also]));
      forgetTokens(tokens.filter((t) => !open.has(t)));
      setWorkers(list);
    } catch {
      setError("offline");
    }
  }, [first]);
  useEffect(() => { void load(); }, [load]);

  async function start() {
    setError(null);
    setPhase("busy");
    try {
      const r = await startRecording();
      if (gone.current) return r.cancel();
      rec.current = r;
      setSaid(null);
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
    let form: FormData;
    try {
      form = new FormData();
      form.set("audio", await r.stop(), "speech.wav");
    } catch {
      setError("no_audio");
      return setPhase("idle");
    }
    form.set("tokens", JSON.stringify(kept().map((k) => k.token)));
    form.set("lang", lang);
    try {
      const res = await fetch("/api/crew/say", { method: "POST", body: form });
      const body = await res.json();
      if (res.ok) setSaid(body as SaidResult);
      else setError(body.error ?? "failed");
    } catch {
      setError("offline");
    }
    setPhase("idle");
  }
  async function send() {
    if (!said) return;
    setPhase("busy");
    setError(null);
    let left = said.items;
    let failed: string | null = null;
    for (const item of said.items) {
      if (!item.day || !item.theirs) continue;
      try {
        const res = await fetch("/api/answer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: item.token, lang, answers: [{ dayEventId: item.day.eventId, theirs: item.agree ? null : item.theirs }] }) });
        if (!res.ok) failed = (await res.json()).error ?? "failed";
        // A changed day or a dead link can't be sent again as it is, so it leaves the list too.
        if (res.ok || res.status === 409 || res.status === 410) left = left.filter((x) => x !== item);
      } catch {
        failed = "offline";
        break;
      }
    }
    const sent = said.items.filter((x) => x.theirs && !left.includes(x)).length;
    if (sent) toast.success(`✓ ${sent}`);
    setSaid(failed ? { ...said, items: left } : null);
    setError(failed);
    await load();
    setPhase("idle");
  }
  const drop = (item: SaidItem) => setSaid((s) => s && { ...s, items: s.items.filter((x) => x !== item) });
  const forget = (w: CrewWorker) => {
    forgetTokens([w.token, ...w.also]);
    setWorkers((list) => list && list.filter((x) => x.token !== w.token));
    setSaid((s) => s && { ...s, items: s.items.filter((x) => x.token !== w.token) });
  };
  const name = (n: string | null) => quickName(n ?? c.workerIs, lang);
  const busy = phase !== "idle";

  return (
    <main className="mx-auto max-w-xl px-5 pt-4 pb-12">
      <header className="flex items-center justify-between gap-3">
        <p className="text-xl font-bold text-primary">Pakkiboli</p>
        <Settings lang={lang} onLang={(l) => { setLang(l); history.replaceState(null, "", `/crew?l=${l}`); }} disabled={busy} />
      </header>
      <h1 className="mt-7 text-3xl">{c.myCrew}</h1>
      <p className="mt-2 text-lg text-muted-foreground">{workers && !workers.length ? c.crewNone : c.crewHelp}</p>
      {error && <p role="alert" className="mt-4 font-semibold text-brick">{errorText(c, error)}</p>}

      {!!workers?.length && (
        <div className="mt-5 grid gap-2">
          <Button disabled={phase === "busy"} aria-pressed={phase === "recording"} className={`h-auto min-h-16 py-2 text-xl font-semibold whitespace-normal ${phase === "recording" ? "bg-brick text-background hover:bg-brick/90" : ""}`} onClick={() => void (phase === "recording" ? stop() : start())}>
            {phase === "recording" ? <Square className="size-5 fill-current" /> : <Mic className="size-6" />}{phase === "recording" ? c.tapDone : c.crewSay}
          </Button>
          <p className="text-muted-foreground">{c.crewExample}</p>
          <p aria-live="polite" className="text-lg font-semibold">{phase === "busy" && !said ? c.writing : ""}</p>
        </div>
      )}

      {said && (
        <section className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3 rounded-lg bg-muted p-4">
          <h2 className="text-xl font-bold">{c.crewCheck}</h2>
          <blockquote className="text-lg [overflow-wrap:anywhere]">{said.heard}</blockquote>
          <ul className="divide-y">
            {said.items.map((item) => (
              <li key={item.token} className="flex items-start justify-between gap-2 py-3">
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="text-xl font-bold">{name(item.workerName)}</p>
                  {item.day && item.theirs ? (
                    <>
                      <p className="text-lg">{c.workerIs}: {factLine(item.day, c)}</p>
                      <p className={`flex gap-1.5 text-lg font-semibold ${item.agree ? "text-primary" : "text-brick"}`}>
                        {item.agree ? <Check className="mt-1 size-5 shrink-0" /> : <X className="mt-1 size-5 shrink-0" />}
                        <span>{c.youSaid}: {factLine(item.theirs, c)}</span>
                      </p>
                    </>
                  ) : <p className="text-lg">{c.crewNoDay}</p>}
                </div>
                <Button variant="ghost" disabled={busy} className="size-12 shrink-0" aria-label={`${c.cancel}: ${name(item.workerName)}`} onClick={() => drop(item)}><X className="size-5" /></Button>
              </li>
            ))}
          </ul>
          {said.unmatched.map((n, i) => <p key={i} className="font-semibold text-brick [overflow-wrap:anywhere]">{c.crewUnknown}: {n}</p>)}
          {said.items.some((x) => x.theirs) && <Button disabled={busy} className="h-14 text-lg font-semibold" onClick={() => void send()}>{c.crewSend}</Button>}
          <Button variant="ghost" disabled={busy} className="h-12 text-base" onClick={() => setSaid(null)}>{c.cancel}</Button>
        </section>
      )}

      <ul className="mt-2 divide-y">
        {workers?.map((w) => (
          <li key={w.token} className="grid gap-1 py-4">
            <a href={`/c/${w.token}`} className="block min-h-13 rounded-md [overflow-wrap:anywhere]">
              <span className="block text-xl font-bold">{name(w.workerName)}</span>
              {w.waiting > 0 && <span className="block text-lg font-semibold text-brick">{w.waiting} {c.waitingCount}</span>}
              {w.today && <span className="block text-lg">{factLine(w.today, c)}</span>}
            </a>
            <Button variant="ghost" disabled={busy} className="h-auto min-h-11 justify-self-end text-base whitespace-normal text-muted-foreground" onClick={() => forget(w)}>{c.forget}</Button>
          </li>
        ))}
      </ul>
    </main>
  );
}
