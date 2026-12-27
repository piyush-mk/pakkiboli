"use client";

import { Mic } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatDate, loggableDates } from "@/lib/dates";
import type { Copy } from "@/lib/i18n";
import { PHRASES } from "@/lib/phrases";
import type { AppState } from "@/lib/server";
import type { Source } from "@/lib/types";
import { money } from "@/lib/format";
import { factLine } from "./facts";
import { ClipButton } from "./record-tools";
import { Standing } from "./standing";
import { useWide } from "./use-wide";

export function DaySheet({ date, state, copy: c, onClose, onSpeak, onAccept }: { date: string | null; state: AppState; copy: Copy; onClose: () => void; onSpeak: (d: string) => void; onAccept: (dayEventId: string) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const d = state.days.find((x) => x.date === date);
  const wide = useWide();
  const canAdd = !!date && loggableDates(state.today).includes(date);
  const title = date ? formatDate(date, "full", PHRASES[state.lang].locale) : "";
  return (
    <Sheet open={!!date} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={wide ? "right" : "bottom"} className={`gap-0 overflow-y-auto px-5 pb-6 ${wide ? "w-full sm:max-w-md" : "max-h-[85dvh] rounded-t-2xl"}`}>
        <SheetHeader className="px-0 pt-5">
          <SheetTitle className="text-2xl">{title}</SheetTitle>
          <SheetDescription className={d ? "sr-only" : "text-lg"}>{d ? c[d.day] : canAdd ? c.notWritten : <>{c.notWritten}<br />{c.tooOld}</>}</SheetDescription>
        </SheetHeader>
        {d && (
          <ul className="divide-y">
            <Fact label={c[d.day]} value={d.earnedPaise ? money(d.earnedPaise) : ""} source={d.sources.day} copy={c} />
            {d.overtimeHours > 0 && <Fact label={c.overtime} value={`${d.overtimeHours} ${c.hours}`} source={d.sources.overtime} copy={c} />}
            {d.paidPaise > 0 && <Fact label={c.wages} value={money(d.paidPaise)} source={d.sources.paid} copy={c} />}
            {d.advancePaise > 0 && <Fact label={c.advance} value={money(d.advancePaise)} source={d.sources.advance} copy={c} />}
          </ul>
        )}
        {d && <Standing status={d.status} copy={c} className="mt-3 text-lg" />}
        {d?.theirs && (
          <div className="mt-2 grid gap-3 rounded-lg bg-muted p-4">
            <p className="text-lg">{c.theySay}: <span className="font-semibold">{factLine(d.theirs, c)}</span></p>
            <Button variant="outline" disabled={busy} className="h-auto min-h-12 bg-card py-2 text-base font-semibold whitespace-normal" onClick={async () => { setBusy(true); await onAccept(d.eventId); setBusy(false); }}>{c.acceptTheirs}</Button>
          </div>
        )}
        {d?.paper && <p className="mt-2 text-muted-foreground">{c.fromPaper}. <a className="font-semibold text-foreground underline underline-offset-4" href={`/api/paper/${d.paper.id}/photo`} target="_blank" rel="noopener noreferrer">{c.seePhoto}</a></p>}
        {!!d?.edits && <p className="mt-2 text-muted-foreground">{c.changed}</p>}
        {canAdd && <Button className="mt-5 h-14 text-lg font-semibold" onClick={() => onSpeak(date)}><Mic className="size-5" />{d ? c.fixDay : c.addDay}</Button>}
      </SheetContent>
    </Sheet>
  );
}

function Fact({ label, value, source, copy }: { label: string; value: string; source?: Source; copy: Copy }) {
  return (
    <li className="flex min-h-16 items-center gap-3 py-2 text-lg">
      <span className="flex-1">{label}</span>
      <span className="font-semibold tabular-nums">{value}</span>
      {source && <ClipButton url={`/api/clip/${source.clipId}`} start={source.start} end={source.end} label={`${copy.hearWords}: ${label}`} stopLabel={copy.stopSound} />}
    </li>
  );
}
