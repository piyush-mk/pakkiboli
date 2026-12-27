"use client";

import { Camera, FileText, IndianRupee, MessageSquareText, Trash2, KeyRound, ReceiptText, Send, ShieldAlert, ShieldCheck } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/format";
import { COPY, errorText } from "@/lib/i18n";
import type { AppState } from "@/lib/server";
import type { Lang } from "@/lib/types";
import { DaySheet } from "./day-sheet";
import { ContractorMenu } from "./contractor-menu";
import { EraseSheet } from "./erase-sheet";
import { ReminderButton } from "./reminder-button";
import { PaperSheet } from "./paper-sheet";
import { StatementSheet } from "./statement-sheet";
import { PaySheet } from "./pay-sheet";
import { KeySheet } from "./key-sheet";
import { MoneySheet } from "./money-sheet";
import { ShareSheet } from "./share-sheet";
import { Settings } from "./settings";
import { Muster } from "./muster";
import { TalkPanel } from "./talk-panel";
import { useTalk } from "./use-talk";

export function Home({ state, setState, onAdd }: { state: AppState; setState: (s: AppState) => void; onAdd: () => void }) {
  const c = COPY[state.lang];
  const talk = useTalk(useCallback((s: AppState) => setState(s), [setState]));
  const [open, setOpen] = useState<string | null>(null);
  const [sharing, setSharing] = useState<"contractor" | "case" | null>(null);
  const [erasing, setErasing] = useState(false);
  const [paper, setPaper] = useState(false);
  const [telling, setTelling] = useState(false);
  const [pay, setPay] = useState(false);
  const [keyOpen, setKeyOpen] = useState(false);
  const [account, setAccount] = useState(false);
  const [switching, setSwitching] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const b = state.balance;

  async function switchTo(lang: Lang) {
    if (lang === state.lang) return;
    setSwitching(true);
    talk.quiet();
    try {
      const res = await fetch("/api/lang", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang }) });
      const body = await res.json();
      if (res.ok) { talk.resetReply(); setState(body); } else toast.error(errorText(c, body.error));
    } catch {
      toast.error(c.e_offline);
    } finally {
      setSwitching(false);
    }
  }

  async function openJob(open: string) {
    if (open === state.jobId) return;
    setSwitching(true);
    talk.quiet();
    try {
      const res = await fetch("/api/job", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ open }) });
      const body = await res.json();
      if (res.ok) { talk.resetReply(); talk.setDate(null); setState(body); } else toast.error(errorText(c, body.error));
    } catch {
      toast.error(c.e_offline);
    } finally {
      setSwitching(false);
    }
  }

  async function accept(dayEventId: string) {
    try {
      const res = await fetch("/api/accept", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ dayEventId }) });
      const body = await res.json();
      if (res.ok) setState(body); else toast.error(errorText(c, body.error));
    } catch {
      toast.error(c.e_offline);
    }
  }

  return (
    <div className="wide:grid wide:min-h-dvh wide:grid-cols-[minmax(18rem,2fr)_3fr]">
      <main className="px-5 pt-4 pb-80 wide:order-2 wide:mx-auto wide:w-full wide:max-w-2xl wide:px-8 wide:py-6">
        <header className="flex items-center justify-between gap-3">
          <p className="text-xl font-bold text-primary">Pakkiboli</p>
          <Settings lang={state.lang} disabled={switching || talk.phase !== "idle"} onLang={(l) => void switchTo(l)} />
        </header>

        <section className="mt-7 wide:mt-4">
          <ContractorMenu state={state} copy={c} disabled={switching || talk.phase !== "idle"} onOpen={(id) => void openJob(id)} onAdd={onAdd} />
          <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
            <span className="text-6xl font-bold tracking-tight tabular-nums">{money(Math.abs(b.duePaise))}</span>
            <span className={`text-2xl font-semibold ${b.duePaise > 0 ? "text-brick" : ""}`}>{b.duePaise > 0 ? c.due : b.duePaise < 0 ? c.extra : c.nothingDue}</span>
          </p>
          <dl className="mt-5 grid grid-cols-[1fr_auto] gap-y-1.5 text-lg">
            {b.openingPaise !== 0 && <Row k={b.openingPaise > 0 ? c.oldMoney : c.oldTook} v={`${b.openingPaise < 0 ? "− " : ""}${money(Math.abs(b.openingPaise))}`} />}
            <Row k={c.worked} v={String(b.daysWorked)} />
            <Row k={c.earned} v={money(b.earnedPaise)} />
            {b.paidPaise > 0 && <Row k={c.wages} v={`− ${money(b.paidPaise)}`} />}
            {b.advancePaise > 0 && <Row k={c.advance} v={`− ${money(b.advancePaise)}`} />}
          </dl>
          {b.unpricedOvertimeHours > 0 && <p className="mt-2 text-muted-foreground">{c.noOvertimeRate}</p>}
          {state.days.length > 0 && <Button variant="outline" className="mt-5 h-auto min-h-14 w-full justify-start gap-3 bg-card px-4 py-2 text-left text-lg font-semibold whitespace-normal" onClick={() => setAccount(true)}><ReceiptText className="size-5" />{c.fullAccount}</Button>}
        </section>

        <Muster state={state} copy={c} onOpen={setOpen} />

        <div className="mt-7 grid gap-2 lg:grid-cols-2">
          {state.days.length > 0 && (
            <>
              <Tool icon={<Send />} label={c.askContractor} onClick={() => setSharing("contractor")} />
              <Tool icon={<FileText />} label={c.caseFile} onClick={() => setSharing("case")} />
              <Tool icon={<MessageSquareText />} label={c.sayWhat} onClick={() => setTelling(true)} />
              <Tool icon={<KeyRound />} label={c.keepSafe} onClick={() => setKeyOpen(true)} strong={!state.hasKey} />
            </>
          )}
          <Tool icon={<IndianRupee />} label={c.payAndOld} onClick={() => setPay(true)} />
          <Tool icon={<Camera />} label={c.addPaper} onClick={() => setPaper(true)} />
            <ReminderButton copy={c} today={state.today} />
        </div>
        <p className={`mt-6 flex items-center gap-2 ${state.intact ? "text-muted-foreground" : "font-semibold text-brick"}`}>
          {state.intact ? <ShieldCheck className="size-5 shrink-0" /> : <ShieldAlert className="size-5 shrink-0" />}
          {state.intact ? c.recordOk : c.recordBad}
        </p>
        <Button variant="ghost" className="mt-4 -ml-3 h-auto min-h-12 justify-start gap-2 px-3 text-base whitespace-normal text-brick" onClick={() => setErasing(true)}><Trash2 className="size-4" />{c.deleteMine}</Button>
      </main>

      <EraseSheet open={erasing} copy={c} onClose={() => setErasing(false)} />
      <PaperSheet open={paper} state={state} copy={c} onClose={() => setPaper(false)} onState={setState} />
      <StatementSheet open={telling} state={state} copy={c} onClose={() => setTelling(false)} onState={setState} />
      <PaySheet open={pay} state={state} copy={c} onClose={() => setPay(false)} onState={setState} />
      <KeySheet open={keyOpen} state={state} copy={c} onClose={() => setKeyOpen(false)} onState={setState} />
      <MoneySheet open={account} state={state} copy={c} onClose={() => setAccount(false)} onDay={(d) => { setAccount(false); setOpen(d); }} />
      <ShareSheet kind={sharing} state={state} copy={c} onClose={() => setSharing(null)} onName={(workerName) => setState({ ...state, workerName })} />
      <TalkPanel ref={panel} state={state} copy={c} talk={talk} />
      <DaySheet date={open} state={state} copy={c} onClose={() => setOpen(null)} onAccept={accept}
        onSpeak={(d) => { setOpen(null); talk.setDate(d === state.today ? null : d); requestAnimationFrame(() => panel.current?.querySelector<HTMLButtonElement>("[data-mic]")?.focus()); }} />
    </div>
  );
}

/** One thing the worker can do. The strong one still needs doing. */
const Tool = ({ icon, label, onClick, strong }: { icon: React.ReactNode; label: string; onClick: () => void; strong?: boolean }) => (
  <Button variant="outline" className={`h-auto min-h-14 justify-start gap-3 bg-card px-4 py-2 text-left text-lg font-semibold whitespace-normal [&_svg]:size-5 ${strong ? "border-2 border-haldi" : ""}`} onClick={onClick}>{icon}{label}</Button>
);

const Row = ({ k, v }: { k: string; v: string }) => (
  <>
    <dt className="text-muted-foreground">{k}</dt>
    <dd className="text-right font-semibold tabular-nums">{v}</dd>
  </>
);
