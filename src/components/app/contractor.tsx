"use client";

import { Check, Users, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDate } from "@/lib/dates";
import { COPY, errorText, type Copy } from "@/lib/i18n";
import { quickName } from "@/lib/names";
import { PHRASES } from "@/lib/phrases";
import type { ContractorView } from "@/lib/shares";
import type { DayFacts, DayType, Lang } from "@/lib/types";
import { rememberWorker } from "./crew";
import { factLine } from "./facts";
import { Settings } from "./settings";

type Day = ContractorView["days"][number];

export function Contractor({ token, lang: first, initial }: { token: string; lang: Lang; initial: ContractorView }) {
  const [lang, setLang] = useState(first);
  const [view, setView] = useState(initial);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const c = COPY[lang];
  useEffect(() => { document.documentElement.lang = lang === "od" ? "or" : lang; }, [lang]);
  // Kept on this phone so the contractor can find every worker who sent a link.
  useEffect(() => { rememberWorker(token, initial.workerName ?? ""); }, [token, initial.workerName]);
  const waiting = view.days.filter((d) => d.status === "waiting");
  const done = view.days.filter((d) => d.status !== "waiting").reverse();

  async function answer(answers: { dayEventId: string; theirs: DayFacts | null }[]) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/answer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, lang, answers }) });
      const body = await res.json();
      if (res.ok) { setView(body); setEditing(null); }
      else if (body.error === "changed") location.reload();
      else setError(errorText(c, body.error));
    } catch {
      setError(c.e_offline);
    } finally {
      setBusy(false);
    }
  }

  const row = (d: Day) => (
    <li key={d.eventId} className="py-5">
      <p className="text-xl font-bold">{formatDate(d.date, "full", PHRASES[lang].locale)}</p>
      <p className="mt-0.5 text-lg">{factLine(d, c)}</p>
      {d.paper && <p className="text-muted-foreground">{c.fromPaper}</p>}
      {d.status === "agreed" && <p className="mt-1.5 font-semibold text-primary">{c.cAgreed}</p>}
      {d.status === "disputed" && d.theirs && <p className="mt-1.5 font-semibold text-brick">{c.cDisputed}: {factLine(d.theirs, c)}</p>}
      {editing === d.eventId ? (
        <Different day={d} copy={c} busy={busy} onCancel={() => setEditing(null)} onSend={(theirs) => void answer([{ dayEventId: d.eventId, theirs }])} />
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {d.status !== "agreed" && <Button disabled={busy} className="h-13 flex-1 text-lg font-semibold" onClick={() => void answer([{ dayEventId: d.eventId, theirs: null }])}><Check className="size-5" />{c.cRight}</Button>}
          <Button disabled={busy} variant="outline" className="h-13 flex-1 bg-card text-lg font-semibold" onClick={() => { setEditing(d.eventId); setError(null); }}><X className="size-5" />{c.cWrong}</Button>
        </div>
      )}
    </li>
  );

  return (
    <main className="mx-auto max-w-xl px-5 pt-4 pb-12">
      <header className="flex items-center justify-between gap-3">
        <p className="text-xl font-bold text-primary">Pakkiboli</p>
        <Settings lang={lang} onLang={setLang} disabled={busy} />
      </header>
      <h1 className="mt-7 text-3xl">{waiting.length ? c.cAsk : c.cNone}</h1>
      <p className="mt-2 text-lg text-muted-foreground">{c.cIntro.replace("{n}", quickName(view.workerName ?? c.workerIs, lang))}</p>
      {error && <p role="alert" className="mt-4 font-semibold text-brick">{error}</p>}
      {waiting.length > 1 && !editing && <Button disabled={busy} className="mt-5 h-14 w-full text-lg font-semibold" onClick={() => void answer(waiting.map((d) => ({ dayEventId: d.eventId, theirs: null })))}>{c.cAll} ({waiting.length})</Button>}
      <ul className="mt-2 divide-y">{waiting.map(row)}{done.map(row)}</ul>
      <Button asChild variant="outline" className="mt-6 h-auto min-h-13 w-full bg-card py-2 text-lg font-semibold whitespace-normal"><a href={`/crew?l=${lang}`}><Users className="size-5" />{c.myCrew}</a></Button>
    </main>
  );
}

function Different({ day, copy: c, busy, onCancel, onSend }: { day: Day; copy: Copy; busy: boolean; onCancel: () => void; onSend: (f: DayFacts) => void }) {
  const from = day.theirs ?? day;
  const [type, setType] = useState<DayType>(from.day);
  const [n, setN] = useState({ ot: from.overtimeHours ? String(from.overtimeHours) : "", paid: from.paidPaise ? String(from.paidPaise / 100) : "", adv: from.advancePaise ? String(from.advancePaise / 100) : "" });
  const rupees = (v: string) => Math.min(100_000, Number(v) || 0) * 100;
  return (
    <form className="mt-3 grid gap-4 rounded-lg bg-muted p-4" onSubmit={(e) => { e.preventDefault(); onSend({ day: type, overtimeHours: type === "none" || type === "unsaid" ? 0 : Math.min(12, Math.round(Number(n.ot) * 2) / 2 || 0), paidPaise: rupees(n.paid), advancePaise: rupees(n.adv) }); }}>
      <fieldset>
        <legend className="mb-2 text-lg font-bold">{c.cWhat}</legend>
        <div className="grid grid-cols-3 gap-2">
          {(["full", "half", "none"] as const).map((t) => (
            <label key={t} className="grid min-h-13 cursor-pointer place-items-center rounded-md border-2 border-input bg-card px-1 text-center font-semibold has-checked:border-mark has-checked:bg-mark has-checked:text-mark-foreground has-focus-visible:outline-3 has-focus-visible:outline-ring">
              <input type="radio" name="day" className="sr-only" checked={type === t} onChange={() => setType(t)} />{c[t]}
            </label>
          ))}
        </div>
      </fieldset>
      {([["paid", c.wages, "₹"], ["adv", c.advance, "₹"], ...(type === "none" || type === "unsaid" ? [] : [["ot", c.overtime, c.hours] as const])] as const).map(([k, label, unit]) => (
        <div key={k} className="flex items-center justify-between gap-3">
          <Label htmlFor={`${day.eventId}-${k}`} className="text-base">{label} ({unit})</Label>
          <Input id={`${day.eventId}-${k}`} inputMode={k === "ot" ? "decimal" : "numeric"} value={n[k]} placeholder="0" onChange={(e) => setN({ ...n, [k]: e.target.value.replace(k === "ot" ? /[^\d.]/g : /\D/g, "").slice(0, 6) })} className="h-12 w-32 bg-card text-right text-lg md:text-lg" />
        </div>
      ))}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy} className="h-13 flex-1 text-lg font-semibold">{c.cSend}</Button>
        <Button type="button" variant="ghost" className="h-13 text-base" onClick={onCancel}>{c.cancel}</Button>
      </div>
    </form>
  );
}
