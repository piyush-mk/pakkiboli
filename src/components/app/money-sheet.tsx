"use client";

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatDate } from "@/lib/dates";
import { money } from "@/lib/format";
import type { Copy } from "@/lib/i18n";
import { byWeek, lastPayment, unpaidDays } from "@/lib/pay";
import { PHRASES } from "@/lib/phrases";
import type { AppState } from "@/lib/server";
import { useWide } from "./use-wide";

/** What is still owed and for which days, then each week's work and pay. */
export function MoneySheet({ open, state, copy: c, onClose, onDay }: { open: boolean; state: AppState; copy: Copy; onClose: () => void; onDay: (date: string) => void }) {
  const wide = useWide();
  const b = state.balance;
  const locale = PHRASES[state.lang].locale;
  const { oldPaise, days: unpaid } = unpaidDays(state.days, b.openingPaise);
  const nothing = !unpaid.length && !oldPaise;
  const last = lastPayment(state.days);
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={wide ? "right" : "bottom"} className={`gap-0 overflow-y-auto px-5 pb-8 text-base ${wide ? "w-full sm:max-w-md" : "max-h-[88dvh] rounded-t-2xl"}`}>
        <SheetHeader className="px-0 pt-5">
          <SheetTitle className="flex flex-wrap items-baseline gap-x-3 text-4xl tabular-nums">
            {money(Math.abs(b.duePaise))}
            <span className={`text-xl font-semibold ${b.duePaise > 0 ? "text-brick" : ""}`}>{b.duePaise > 0 ? c.due : b.duePaise < 0 ? c.extra : c.nothingDue}</span>
          </SheetTitle>
          <SheetDescription className="text-base">{last ? `${c.lastPaid}: ${money(last.paise)}, ${formatDate(last.date, "dayMonth", locale)}` : c.oldestFirst}</SheetDescription>
        </SheetHeader>

        <section className="mt-5">
          <h3 className="text-xl">{nothing ? c.allPaid : c.unpaidDays}</h3>
          {!nothing && (
            <ul className="mt-2 divide-y">
              {oldPaise > 0 && <li className="flex min-h-14 items-center justify-between gap-4 py-2.5 text-lg"><span>{c.oldMoney}</span><span className="font-semibold tabular-nums">{money(oldPaise)} {c.left}</span></li>}
              {unpaid.map((u) => (
                <li key={u.date}>
                  <button type="button" className="grid min-h-14 w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 py-2.5 text-left text-lg" onClick={() => onDay(u.date)}>
                    <span>{formatDate(u.date, "full", locale)}</span>
                    <span className="font-semibold tabular-nums">{money(u.leftPaise)} {c.left}</span>
                    {u.leftPaise < u.earnedPaise && <Meter part={u.earnedPaise - u.leftPaise} whole={u.earnedPaise} />}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!nothing && last && <p className="mt-2 text-muted-foreground">{c.oldestFirst}</p>}
        </section>

        <section className="mt-7">
          <h3 className="text-xl">{c.byWeek}</h3>
          <ul className="mt-2 divide-y">
            {byWeek(state.days).map((w) => (
              <li key={w.from} className="grid grid-cols-1 gap-1.5 py-3">
                <p className="text-lg font-semibold">{formatDate(w.from, "dayMonth", locale)} – {formatDate(w.to, "dayMonth", locale)}</p>
                <Row k={c.worked} v={String(w.daysWorked)} />
                <Row k={c.earned} v={money(w.earnedPaise)} />
                <Row k={c.gotMoney} v={money(w.gotPaise)} />
                {w.earnedPaise > 0 && <Meter part={w.gotPaise} whole={w.earnedPaise} />}
              </li>
            ))}
          </ul>
        </section>
      </SheetContent>
    </Sheet>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => <p className="flex justify-between gap-3"><span className="text-muted-foreground">{k}</span><span className="font-semibold tabular-nums">{v}</span></p>;

/** Received out of earned. The numbers are always written next to it. */
const Meter = ({ part, whole }: { part: number; whole: number }) => (
  <span aria-hidden className="col-span-full block h-2 overflow-hidden rounded-full bg-input/35">
    <span className="block h-full rounded-full bg-mark" style={{ width: `${Math.min(100, (part / whole) * 100)}%` }} />
  </span>
);
