"use client";

import { Camera, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { addDays, formatDate } from "@/lib/dates";
import { errorText, type Copy } from "@/lib/i18n";
import type { PaperDay } from "@/lib/paper";
import { smallPhoto } from "@/lib/photo";
import { PHRASES } from "@/lib/phrases";
import type { AppState } from "@/lib/server";
import type { DayType } from "@/lib/types";
import { useWide } from "./use-wide";

interface Row { key: number; date: string; day: DayType; ot: string; paid: string; adv: string }
const TRIES = 40;

/** Reads a photographed page into days. The worker checks every line before anything is written. */
export function PaperSheet({ open, state, copy: c, onClose, onState }: { open: boolean; state: AppState; copy: Copy; onClose: () => void; onState: (s: AppState) => void }) {
  const wide = useWide();
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={wide ? "right" : "bottom"} className={`gap-0 overflow-y-auto px-5 pb-6 ${wide ? "w-full sm:max-w-lg" : "max-h-[92dvh] rounded-t-2xl"}`}>
        <SheetHeader className="px-0 pt-5 pr-10">
          <SheetTitle className="text-2xl">{c.addPaper}</SheetTitle>
          <SheetDescription className="text-lg text-foreground">{c.paperHelp}</SheetDescription>
        </SheetHeader>
        {open && <Body state={state} copy={c} onDone={(s) => { onState(s); onClose(); }} />}
      </SheetContent>
    </Sheet>
  );
}

function Body({ state, copy: c, onDone }: { state: AppState; copy: Copy; onDone: (s: AppState) => void }) {
  const [id, setId] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<"reading" | "saving" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const gone = useRef(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  const had = new Set(state.days.map((d) => d.date));
  const count = rows?.filter((r) => r.date && !had.has(r.date)).length ?? 0;
  const twice = new Set(rows?.map((r) => r.date).filter((d, i, all) => d && all.indexOf(d) !== i));

  async function read(f: File) {
    setBusy("reading");
    setError(null);
    setRows(null);
    try {
      const form = new FormData();
      form.set("photo", await smallPhoto(f).catch(() => { throw new Error("bad_photo"); }), "page.jpg");
      const res = await fetch("/api/paper", { method: "POST", body: form });
      const made = await res.json();
      if (!res.ok) throw new Error(made.error);
      for (let i = 0; i < TRIES && !gone.current; i++) {
        await new Promise((r) => setTimeout(r, 1500));
        const got = await fetch(`/api/paper/${made.id}`);
        const body = await got.json();
        if (!got.ok) throw new Error(body.error);
        if (body.state === "reading") continue;
        if (body.state !== "ready") throw new Error(body.state);
        setId(made.id);
        setRows((body.days as PaperDay[]).map((d, key) => ({ key, date: d.date ?? "", day: d.day, ot: d.overtimeHours ? String(d.overtimeHours) : "", paid: d.paidPaise ? String(d.paidPaise / 100) : "", adv: d.advancePaise ? String(d.advancePaise / 100) : "" })));
        return;
      }
      if (!gone.current) throw new Error("paper_failed");
    } catch (e) {
      setError(e instanceof TypeError ? "offline" : e instanceof Error ? e.message : "failed");
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    if (!rows || !id) return;
    setBusy("saving");
    setError(null);
    const works = (d: DayType) => d === "full" || d === "half";
    try {
      const res = await fetch(`/api/paper/${id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ days: rows.filter((r) => !had.has(r.date)).map((r) => ({ date: r.date, day: r.day, overtimeHours: works(r.day) ? Math.min(12, Math.round((Number(r.ot) || 0) * 2) / 2) : 0, paidPaise: (Number(r.paid) || 0) * 100, advancePaise: (Number(r.adv) || 0) * 100 })) }) });
      const body = await res.json();
      if (res.ok) return onDone(body);
      setError(body.error);
    } catch {
      setError("offline");
    } finally {
      setBusy(null);
    }
  }
  const change = (key: number, patch: Partial<Row>) => { setRows(rows!.map((r) => (r.key === key ? { ...r, ...patch } : r))); setError(null); };
  const digits = (v: string, max = 6) => v.replace(/\D/g, "").slice(0, max);

  return (
    <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4">
      <input ref={file} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void read(f); }} />
      <p aria-live="polite" className="text-lg font-semibold empty:hidden">{busy === "reading" ? c.readingPaper : rows ? c.checkRows : ""}</p>
      {rows && (
        <ul className="grid gap-3">
          {rows.map((r) => (
            <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-x-2 gap-y-3 rounded-lg border bg-card p-3">
              <label className="grid gap-1"><span className="text-muted-foreground">{c.date}</span>
                <Input type="date" value={r.date} max={state.today} min={addDays(state.today, -400)} aria-invalid={!r.date || twice.has(r.date)} onChange={(e) => change(r.key, { date: e.target.value })} className="h-12 bg-background text-base" /></label>
              <div className="flex items-end gap-2">
                <label className="grid min-w-0 flex-1 gap-1"><span className="text-muted-foreground">{c.work}</span>
                  <select value={r.day} onChange={(e) => change(r.key, { day: e.target.value as DayType })} className="h-12 w-full min-w-0 rounded-md border border-input bg-background px-1.5 text-base">
                    {(["full", "half", "none", "unsaid"] as const).map((d) => <option key={d} value={d}>{c[d]}</option>)}
                  </select></label>
                <Button variant="ghost" size="icon" className="size-12 shrink-0" aria-label={c.removeRow} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}><X className="size-5" /></Button>
              </div>
              {had.has(r.date) ? <p className="col-span-2 font-semibold text-muted-foreground">{formatDate(r.date, "dayMonth", PHRASES[state.lang].locale)}: {c.alreadyThere}</p> : (
                <div className="col-span-2 grid grid-cols-3 gap-3">
                  {([["paid", `${c.received} (₹)`], ["adv", `${c.advance} (₹)`], ["ot", `${c.overtime} (${c.hours})`]] as const).map(([k, label]) => (
                    <label key={k} className="grid content-end gap-1"><span className="text-sm leading-tight text-muted-foreground">{label}</span>
                      <Input inputMode={k === "ot" ? "decimal" : "numeric"} value={r[k]} placeholder="0" onChange={(e) => change(r.key, { [k]: k === "ot" ? e.target.value.replace(/[^\d.]/g, "").slice(0, 4) : digits(e.target.value) })} className="h-12 bg-background text-lg tabular-nums md:text-lg" /></label>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="font-semibold text-brick">{errorText(c, error)}</p>}
      {rows && <Button disabled={!!busy || !count || rows.some((r) => !r.date) || twice.size > 0} className="h-auto min-h-14 py-2 text-lg font-semibold whitespace-normal" onClick={() => void save()}>{c.writeDays} ({count})</Button>}
      <Button variant={rows ? "outline" : "default"} disabled={!!busy} className="h-auto min-h-14 py-2 text-lg font-semibold whitespace-normal" onClick={() => file.current?.click()}><Camera className="size-5" />{c.takePhoto}</Button>
    </div>
  );
}
