"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { errorText, type Copy } from "@/lib/i18n";
import type { AppState } from "@/lib/server";
import { useWide } from "./use-wide";

/** Changes the agreed pay, and adds money owed from before the record started. */
export function PaySheet({ open, state, copy: c, onClose, onState }: { open: boolean; state: AppState; copy: Copy; onClose: () => void; onState: (s: AppState) => void }) {
  const wide = useWide();
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={wide ? "right" : "bottom"} className={`gap-0 overflow-y-auto px-5 pb-6 ${wide ? "w-full sm:max-w-md" : "max-h-[88dvh] rounded-t-2xl"}`}>
        <SheetHeader className="px-0 pt-5 pr-10">
          <SheetTitle className="text-2xl">{c.payAndOld}</SheetTitle>
          <SheetDescription className="text-lg text-foreground">{state.job.contractorName}</SheetDescription>
        </SheetHeader>
        {open && <Form state={state} copy={c} onSaved={(s) => { onState(s); onClose(); }} />}
      </SheetContent>
    </Sheet>
  );
}

function Form({ state, copy: c, onSaved }: { state: AppState; copy: Copy; onSaved: (s: AppState) => void }) {
  const { job } = state;
  const old = (job.openingPaise ?? 0) / 100;
  const [rate, setRate] = useState(String(job.ratePaise / 100));
  const [extra, setExtra] = useState(job.overtimePaisePerHour ? String(job.overtimePaisePerHour / 100) : "");
  const [from, setFrom] = useState<"today" | "start">("today");
  const [amount, setAmount] = useState(old ? String(Math.abs(old)) : "");
  const [kind, setKind] = useState<"owed" | "took">(old < 0 ? "took" : "owed");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const payChanged = rate !== String(job.ratePaise / 100) || extra !== (job.overtimePaisePerHour ? String(job.overtimePaisePerHour / 100) : "");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!Number(rate)) return setError(c.needRate);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/pay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ rateRupees: Number(rate), overtimeRupees: Number(extra) || null, from, oldRupees: Number(amount || 0) * (kind === "took" ? -1 : 1) || 0 }) });
      const body = await res.json();
      if (res.ok) return onSaved(body);
      setError(errorText(c, body.error));
    } catch {
      setError(c.e_offline);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} noValidate className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-5">
      <Rupees id="pay-day" label={c.rateNow} value={rate} max={5} onChange={setRate} />
      <Rupees id="pay-extra" label={c.otNow} value={extra} max={4} placeholder={c.notFixed} onChange={setExtra} />
      {payChanged && <Choice name="from" legend={c.fromWhen} value={from} options={[["today", c.fromToday], ["start", c.fromStart]]} onChange={setFrom} />}
      <div className="grid gap-3 border-t pt-5">
        <Rupees id="pay-old" label={c.oldMoney} value={amount} max={6} placeholder="0" onChange={setAmount} />
        {Number(amount) > 0 && <Choice name="kind" legend={c.oldMoney} hidden value={kind} options={[["owed", c.oldOwed], ["took", c.oldTook]]} onChange={setKind} />}
      </div>
      {error && <p role="alert" className="font-semibold text-brick">{error}</p>}
      <Button type="submit" disabled={busy} className="h-14 text-lg font-semibold">{c.saveIt}</Button>
    </form>
  );
}

const Rupees = ({ id, label, value, max, placeholder, onChange }: { id: string; label: string; value: string; max: number; placeholder?: string; onChange: (v: string) => void }) => (
  <div className="grid gap-1.5">
    <Label htmlFor={id} className="text-base font-semibold">{label}</Label>
    <div className="relative">
      <span aria-hidden className="absolute inset-y-0 left-4 grid place-items-center text-xl text-muted-foreground">₹</span>
      <Input id={id} inputMode="numeric" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, max))} className="h-14 bg-card pl-10 text-xl md:text-xl" />
    </div>
  </div>
);

function Choice<T extends string>({ name, legend, hidden, value, options, onChange }: { name: string; legend: string; hidden?: boolean; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <fieldset>
      <legend className={hidden ? "sr-only" : "mb-2 text-base font-semibold"}>{legend}</legend>
      <div className="grid grid-cols-2 gap-2">
        {options.map(([v, label]) => (
          <label key={v} className="grid min-h-13 cursor-pointer place-items-center rounded-md border-2 border-input bg-card px-2 py-1 text-center font-semibold has-checked:border-mark has-checked:bg-mark has-checked:text-mark-foreground has-focus-visible:outline-3 has-focus-visible:outline-ring">
            <input type="radio" name={name} className="sr-only" checked={value === v} onChange={() => onChange(v)} />{label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
