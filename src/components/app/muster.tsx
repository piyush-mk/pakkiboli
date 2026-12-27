"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDate, loggableDates } from "@/lib/dates";
import type { Copy } from "@/lib/i18n";
import { PHRASES } from "@/lib/phrases";
import type { AppState, DayView } from "@/lib/server";

const pad = (n: number) => String(n).padStart(2, "0");

/** The month as a hajri sheet: filled for a full day, half filled for half, a dash for no work. */
export function Muster({ state, copy: c, onOpen }: { state: AppState; copy: Copy; onOpen: (date: string) => void }) {
  const [ty, tm] = state.today.split("-").map(Number) as [number, number];
  const [back, setBack] = useState(0);
  const first = new Date(Date.UTC(ty, tm - 1 - back, 1));
  const y = first.getUTCFullYear();
  const m = first.getUTCMonth() + 1;
  const locale = PHRASES[state.lang].locale;
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const byDate = new Map(state.days.map((d) => [d.date, d]));
  const open = new Set(loggableDates(state.today));
  const oldest = state.days[0]?.date.slice(0, 7);
  const canGoBack = back < 1 || (oldest !== undefined && oldest < `${y}-${pad(m)}`);
  // Any Monday gives the weekday initials in the chosen language.
  const names = Array.from({ length: 7 }, (_, i) => formatDate(`2026-12-${21 + i}`, "weekdayShort", locale));

  return (
    <section className="mt-8 wide:mt-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl">{formatDate(`${y}-${pad(m)}-01`, "month", locale)}</h2>
        <div className="flex">
          <Button variant="ghost" size="icon" className="size-12" aria-label={c.prevMonth} disabled={!canGoBack} onClick={() => setBack(back + 1)}><ChevronLeft className="size-6" /></Button>
          <Button variant="ghost" size="icon" className="size-12" aria-label={c.nextMonth} disabled={back === 0} onClick={() => setBack(back - 1)}><ChevronRight className="size-6" /></Button>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1.5 text-center">
        {names.map((n, i) => <span key={i} className="overflow-hidden pb-1 text-sm max-[359px]:text-[0.65rem] text-muted-foreground">{n}</span>)}
        {Array.from({ length: (first.getUTCDay() + 6) % 7 }, (_, i) => <span key={`x${i}`} />)}
        {Array.from({ length: count }, (_, i) => {
          const date = `${y}-${pad(m)}-${pad(i + 1)}`;
          return <Cell key={date} n={i + 1} date={date} d={byDate.get(date)} today={state.today} canAdd={open.has(date)} copy={c} locale={locale} onOpen={onOpen} />;
        })}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
        <Key kind="full" label={c.full} /><Key kind="half" label={c.half} /><Key kind="none" label={c.none} />
        <li className="flex items-center gap-2"><span aria-hidden className="h-1.5 w-5 rounded-full bg-haldi" />{c.gotMoney}</li>
      </ul>
    </section>
  );
}

const MARK = {
  full: "border-mark bg-mark text-mark-foreground",
  half: "border-mark bg-[linear-gradient(to_top,var(--mark)_50%,var(--card)_50%)] text-foreground",
  none: "border-input bg-card text-muted-foreground",
  unsaid: "border-dashed border-input bg-card text-foreground",
};

const Key = ({ kind, label }: { kind: keyof typeof MARK; label: string }) => (
  <li className="flex items-center gap-2">
    <span aria-hidden className={`relative size-5 rounded-sm border-2 ${MARK[kind]}`}>{kind === "none" && <Dash />}</span>{label}
  </li>
);
const Dash = () => <span aria-hidden className="absolute inset-x-1/4 top-1/2 h-0.5 -translate-y-1/2 bg-current" />;

function Cell({ n, date, d, today, canAdd, copy: c, locale, onOpen }: { n: number; date: string; d?: DayView; today: string; canAdd: boolean; copy: Copy; locale: string; onOpen: (d: string) => void }) {
  const future = date > today;
  const name = formatDate(date, "dayMonth", locale);
  const what = d ? [c[d.day], d.paidPaise + d.advancePaise ? c.gotMoney : "", d.status === "disputed" ? c.sDisputed : d.status === "agreed" ? c.sAgreed : ""].filter(Boolean).join(", ") : future ? c.future : c.notWritten;
  return (
    <button type="button" disabled={future} onClick={() => onOpen(date)} aria-label={`${name}: ${what}`} aria-current={date === today ? "date" : undefined}
      className={`relative aspect-square rounded-md wide:aspect-auto wide:h-13 border-2 text-lg font-semibold tabular-nums transition-transform active:scale-95 ${
        d ? MARK[d.day] : future ? "border-transparent text-input" : canAdd ? "border-dashed border-input bg-card" : "border-transparent bg-cement text-muted-foreground"
      } ${date === today ? "ring-3 ring-haldi ring-offset-2 ring-offset-background" : ""}`}>
      <span className={d?.day === "half" ? "absolute inset-x-0 top-0 grid h-1/2 place-items-center text-base leading-none" : d && d.paidPaise + d.advancePaise > 0 ? "relative -top-1" : ""}>{n}</span>
      {d?.day === "none" && <span aria-hidden className="absolute inset-x-1/4 top-1/2 h-0.5 -rotate-12 bg-current" />}
      {d?.status === "disputed" && <span aria-hidden className="absolute -top-2 -right-2 grid size-4.5 place-items-center rounded-full bg-brick text-[0.7rem] font-bold text-background">!</span>}
      {d?.status === "agreed" && <span aria-hidden className="absolute -top-2 -right-2 grid size-4.5 place-items-center rounded-full border border-mark bg-card text-[0.65rem] font-bold text-foreground">✓</span>}
      {d && d.paidPaise + d.advancePaise > 0 && <span aria-hidden className="absolute inset-x-1/4 bottom-1 h-1.5 rounded-full bg-haldi" />}
    </button>
  );
}
