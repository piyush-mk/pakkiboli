"use client";

import { Mic, Square, Volume2, X } from "lucide-react";
import type { Ref } from "react";
import { Button } from "@/components/ui/button";
import { errorText, type Copy } from "@/lib/i18n";
import { dayName } from "@/lib/phrases";
import type { AppState } from "@/lib/server";
import type { DraftEntry, Lang } from "@/lib/types";
import { money } from "@/lib/format";
import type { useTalk } from "./use-talk";

export function TalkPanel({ ref, state, copy: c, talk }: { ref: Ref<HTMLElement>; state: AppState; copy: Copy; talk: ReturnType<typeof useTalk> }) {
  const { phase, reply, error, date } = talk;
  const draft = state.draft;
  const confirming = draft?.stage === "confirming";
  const todayDone = state.days.some((d) => d.date === state.today);
  const question = draft ? draft.said : reply && reply.outcome !== "saved" && reply.outcome !== "dropped" ? reply.say
    : date ? `${dayName(date, state.today, state.lang)}: ${c.aboutDay}` : todayDone ? c.todayDone : c.didYouWork;
  const busy = phase === "sending" || phase === "starting";

  return (
    <section ref={ref} aria-label={c.tapSpeak}
      className="on-tarp fixed inset-x-0 bottom-0 z-20 max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-panel px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-white wide:sticky wide:top-0 wide:order-1 wide:flex wide:h-dvh wide:max-h-none wide:flex-col wide:justify-center wide:rounded-none wide:px-8 xl:px-12">
      <div aria-live="polite" className="min-h-14">
        {phase === "sending" ? <p className="text-2xl font-semibold">{c.writing}</p>
          : phase === "recording" ? <Level value={talk.level} />
          : confirming ? <Slip entries={draft.entries} today={state.today} lang={state.lang} copy={c} heard={reply?.heard ?? null} />
          : <div className="flex items-start justify-between gap-3">
              <p className="text-2xl leading-snug font-semibold wide:text-3xl xl:text-4xl">{question}</p>
              {date && !draft && <Button variant="ghost" size="icon" aria-label={c.back} className="size-11 shrink-0 text-white hover:bg-white/15 hover:text-white" onClick={() => talk.setDate(null)}><X className="size-6" /></Button>}
            </div>}
        {!confirming && phase === "idle" && reply?.heard && draft && <p className="mt-2 text-white/80">{c.youSaid}: {reply.heard}</p>}
      </div>
      {error && phase === "idle" && <p role="alert" className="mt-3 rounded-md bg-card px-4 py-3 font-semibold text-brick">{errorText(c, error)}</p>}

      <div className="mt-4 grid gap-2.5 wide:mt-8">
        {confirming && phase === "idle" && (
          <Button className="h-16 bg-haldi text-xl font-bold text-ink hover:bg-haldi/90" onClick={() => talk.decide(draft.id, "save")}>{c.yesWrite}</Button>
        )}
        <Button data-mic disabled={busy} aria-pressed={phase === "recording"} onClick={() => void (phase === "recording" ? talk.stop() : talk.start())}
          className={confirming && phase === "idle"
            ? "h-14 border-2 border-white bg-transparent text-lg font-semibold text-white hover:bg-white/15"
            : `h-20 text-2xl font-bold wide:h-24 ${phase === "recording" ? "bg-card text-brick hover:bg-card/90" : "bg-haldi text-ink hover:bg-haldi/90"} disabled:opacity-60`}>
          {phase === "recording" ? <Square className="size-6 fill-current" /> : <Mic className={confirming && phase === "idle" ? "size-5" : "size-7"} />}
          {phase === "recording" ? c.tapDone : confirming && phase === "idle" ? c.sayFix : c.tapSpeak}
        </Button>
        {phase === "idle" && (draft || reply?.audio) && (
          <div className="flex justify-between">
            {reply?.audio ? <Button variant="ghost" className="h-11 gap-2 px-2 text-base text-white hover:bg-white/15 hover:text-white" onClick={() => talk.play(reply.audio)}><Volume2 className="size-5" />{c.playAgain}</Button> : <span />}
            {draft && <Button variant="ghost" className="h-11 px-2 text-base text-white hover:bg-white/15 hover:text-white" onClick={() => talk.decide(draft.id, "drop")}>{c.dontWrite}</Button>}
          </div>
        )}
      </div>
    </section>
  );
}

const Level = ({ value }: { value: number }) => (
  <div aria-hidden className="flex h-14 items-center gap-1.5">
    {Array.from({ length: 24 }, (_, i) => {
      const shape = 0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + 0.6));
      return <span key={i} className="flex-1 rounded-full bg-white transition-[height] duration-75" style={{ height: `${10 + Math.min(90, value * shape * 110)}%` }} />;
    })}
  </div>
);

/** What will be written, as a paper slip. */
function Slip({ entries, today, lang, copy: c, heard }: { entries: DraftEntry[]; today: string; lang: Lang; copy: Copy; heard: string | null }) {
  return (
    <>
      {heard && <p className="mb-3 text-white/85">{c.youSaid}: {heard}</p>}
      <ul className="divide-y divide-dashed divide-input rounded-lg bg-card px-4 text-foreground">
        {entries.map((e) => (
          <li key={e.date} className="py-3">
            <p className="flex justify-between gap-3 text-xl font-bold"><span>{dayName(e.date, today, lang)}</span><span>{c[e.day ?? "none"]}</span></p>
            {!!e.overtimeHours && <Line k={c.overtime} v={`${e.overtimeHours} ${c.hours}`} />}
            {!!e.paidPaise && <Line k={c.wages} v={money(e.paidPaise)} />}
            {!!e.advancePaise && <Line k={c.advance} v={money(e.advancePaise)} />}
          </li>
        ))}
      </ul>
    </>
  );
}
const Line = ({ k, v }: { k: string; v: string }) => <p className="flex justify-between gap-3 text-lg"><span className="text-muted-foreground">{k}</span><span className="font-semibold tabular-nums">{v}</span></p>;
