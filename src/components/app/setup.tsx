"use client";

import { ArrowLeft, ArrowRight, BookUser, KeyRound, Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { canPickContact, pickContact } from "@/lib/contacts";
import { errorText, NATIVE, type Copy } from "@/lib/i18n";
import type { AppState } from "@/lib/server";
import type { Lang } from "@/lib/types";

type Step = "who" | "pay" | "extra" | "agree";
const STEPS: Step[] = ["who", "pay", "extra", "agree"];
interface Answers { name: string; phone: string | null; rate: number | null; extra: number | null }

/** Setup as a short chat: one question at a time, with each answer still there to change. */
export function Setup({ lang, copy: c, onBack, onHave, onDone, add = false }: { lang: Lang; copy: Copy; add?: boolean; onBack: () => void; onHave?: () => void; onDone: (s: AppState) => void }) {
  const [a, setA] = useState<Answers>({ name: "", phone: null, rate: null, extra: null });
  const [step, setStep] = useState<Step>("who");
  const [reached, setReached] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const at = STEPS.indexOf(step);

  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [step]);

  const ask: Record<Step, string> = { who: c.forWhom, pay: c.askPay, extra: c.askOt, agree: c.lastThing };
  const said: Record<Step, string> = { who: a.name, pay: `₹${a.rate}`, extra: a.extra ? `₹${a.extra}` : c.notFixed, agree: "" };

  function answer(patch: Partial<Answers>) {
    setA({ ...a, ...patch });
    setError(null);
    // The worker agreed to recording when they started, so adding a contractor ends with the pay.
    if (add && (step === "extra" || reached >= 2)) return void finish({ ...a, ...patch });
    const next = Math.max(at + 1, reached);
    setReached(next);
    setStep(STEPS[next]!);
  }

  async function finish(a: Answers) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(add ? "/api/job" : "/api/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...(add ? {} : { lang, consent: true }), contractorName: a.name, contractorPhone: a.phone, site: null, rateRupees: a.rate, overtimeRupees: a.extra }),
      });
      const body = await res.json();
      if (res.status === 409 && !add) return location.reload();
      if (!res.ok) return setError(errorText(c, body.error));
      onDone(body);
    } catch {
      setError(c.e_offline);
    } finally {
      setBusy(false);
    }
  }

  // Answered questions, then the one being asked. When changing an old answer, later ones wait out of sight.
  return (
    <div className="flex min-h-dvh flex-col wide:grid wide:grid-cols-[minmax(18rem,2fr)_3fr]">
      <div className="on-tarp hidden bg-panel p-10 text-white wide:flex wide:flex-col wide:justify-center">
        <p className="text-5xl font-bold tracking-tight">Pakkiboli</p>
        <p className="mt-3 max-w-[24ch] text-xl text-white/85">{c.tagline}</p>
      </div>
      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 wide:justify-center wide:px-8">
        <div className="-mx-3 mt-3 flex flex-wrap justify-between gap-x-3 wide:absolute wide:top-3">
          <Button variant="ghost" className="h-12 px-3 text-base" onClick={onBack} aria-label={add ? c.back : `${c.language}: ${NATIVE[lang]}`}>{add ? <><ArrowLeft className="size-4" />{c.back}</> : <>{NATIVE[lang]}<Pencil className="size-4" /></>}</Button>
          {at === 0 && onHave && <Button variant="ghost" className="h-12 px-3 text-base" onClick={onHave}><KeyRound className="size-4" />{c.haveRecord}</Button>}
        </div>
        <ol className="flex flex-1 flex-col justify-end gap-3 pt-6 pb-5 wide:flex-none" aria-live="polite">
          {STEPS.slice(0, at).map((s) => (
            <li key={s} className="grid gap-2">
              <p className="max-w-[85%] text-lg text-muted-foreground">{ask[s]}</p>
              <button onClick={() => { setStep(s); setError(null); }} aria-label={`${said[s]}. ${c.change}`}
                className="flex max-w-[85%] items-center gap-2 justify-self-end rounded-2xl rounded-br-sm bg-haldi px-4 py-2.5 text-left text-xl font-semibold text-ink">
                <span className="min-w-0 [overflow-wrap:anywhere]">{said[s]}</span><Pencil aria-hidden className="size-4 shrink-0" />
              </button>
            </li>
          ))}
          <li><h1 className="mt-3 text-3xl">{ask[step]}</h1>{step === "agree" && <p className="mt-2 text-xl">{c.consent}</p>}</li>
        </ol>
        <div className="pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {error && <p role="alert" className="mb-3 font-semibold text-brick">{error}</p>}
          {step === "who" && <Who key="who" copy={c} name={a.name} onError={setError} onAnswer={(name, phone) => answer({ name, phone: phone ?? (name === a.name ? a.phone : null) })} />}
          {step === "pay" && <Rupees key="pay" copy={c} value={a.rate} max={20_000} quick={[500, 600, 700, 800]} onError={() => setError(c.needRate)} onAnswer={(rate) => answer({ rate })} />}
          {step === "extra" && <Rupees key="extra" copy={c} value={a.extra} max={5_000} quick={[50, 75, 100]} skip={c.notFixed} onError={() => setError(c.needRate)} onAnswer={(extra) => answer({ extra })} />}
          {step === "agree" && <Button disabled={busy} className="h-16 w-full text-xl font-semibold" onClick={() => void finish(a)}>{c.start}</Button>}
          <div ref={end} />
        </div>
      </main>
    </div>
  );
}

function Who({ copy: c, name, onAnswer, onError }: { copy: Copy; name: string; onAnswer: (name: string, phone: string | null) => void; onError: (e: string | null) => void }) {
  const [v, setV] = useState(name);
  const [phone, setPhone] = useState<string | null>(null);
  const [contacts, setContacts] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => setContacts(canPickContact()), []);

  async function pick() {
    onError(null);
    try {
      const p = await pickContact();
      if (!p) return;
      if (p.name) return onAnswer(p.name, p.phone);
      setPhone(p.phone);
      onError(c.noContactName);
      input.current?.focus();
    } catch {
      input.current?.focus(); // The list couldn't open, so typing is still there.
    }
  }

  return (
    <>
      {contacts && (
        <>
          <Button className="h-16 w-full gap-3 text-xl font-semibold" onClick={() => void pick()}><BookUser className="size-6" />{c.pickContact}</Button>
          <p className="my-3 text-center text-muted-foreground">{c.orType}</p>
        </>
      )}
      <AnswerBar label={c.next} onSubmit={() => (v.trim() ? onAnswer(v.trim(), phone) : (onError(c.needName), input.current?.focus()))}>
        <Input ref={input} value={v} onChange={(e) => { setV(e.target.value); onError(null); }} aria-label={c.typeName} placeholder={c.typeName} maxLength={80} autoComplete="off" enterKeyHint="next" className="h-14 bg-card px-4 text-xl placeholder:text-muted-foreground md:text-xl" />
      </AnswerBar>
    </>
  );
}

function Rupees({ copy: c, value, max, quick, skip, onAnswer, onError }: { copy: Copy; value: number | null; max: number; quick: number[]; skip?: string; onAnswer: (n: number | null) => void; onError: () => void }) {
  const [v, setV] = useState(value ? String(value) : "");
  const n = Number(v);
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2">
        {quick.map((q) => <Button key={q} variant="outline" className="h-12 min-w-18 flex-1 bg-card text-lg font-semibold tabular-nums" onClick={() => onAnswer(q)}>₹{q}</Button>)}
        {skip && <Button variant="outline" className="h-12 flex-auto bg-card text-lg font-semibold" onClick={() => onAnswer(null)}>{skip}</Button>}
      </div>
      <AnswerBar label={c.next} onSubmit={() => (n >= 1 && n <= max ? onAnswer(n) : onError())}>
        <span aria-hidden className="absolute inset-y-0 left-4 grid place-items-center text-xl text-muted-foreground">₹</span>
        <Input value={v} onChange={(e) => setV(e.target.value.replace(/\D/g, "").slice(0, String(max).length))} inputMode="numeric" enterKeyHint="next" aria-label={c.askPay} className="h-14 bg-card pl-10 text-xl md:text-xl" />
      </AnswerBar>
    </>
  );
}

const AnswerBar = ({ children, label, onSubmit }: { children: React.ReactNode; label: string; onSubmit: () => void }) => (
  <form className="flex gap-2" noValidate onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
    <div className="relative flex-1">{children}</div>
    <Button type="submit" className="h-14 w-16 shrink-0" aria-label={label}><ArrowRight className="size-6" /></Button>
  </form>
);
