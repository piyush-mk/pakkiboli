"use client";

import { Play, Printer, Square } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { COPY } from "@/lib/i18n";
import type { Lang } from "@/lib/types";
import { Settings } from "./settings";

export function RecordTools({ lang }: { lang: Lang }) {
  const router = useRouter();
  return (
    <div className="flex flex-wrap justify-between gap-3 print:hidden">
      <Button className="h-12 px-4 text-base font-semibold" onClick={() => print()}><Printer className="size-5" />{COPY[lang].printIt}</Button>
      <Settings lang={lang} onLang={(l) => router.replace(`?l=${l}`, { scroll: false })} />
    </div>
  );
}

/** Plays just the words behind one fact, or the whole recording if they couldn't be found in it. */
export function ClipButton({ url: from, start, end, label, stopLabel }: { url: string; start: number | null; end: number | null; label: string; stopLabel: string }) {
  const el = useRef<HTMLAudioElement | null>(null);
  const gone = useRef(false);
  const [on, setOn] = useState(false);
  useEffect(() => { gone.current = false; return () => { gone.current = true; el.current?.pause(); }; }, []);
  const toggle = async () => {
    if (on) return el.current?.pause();
    setOn(true);
    let url: string | null = null;
    const done = () => { setOn(false); if (url) URL.revokeObjectURL(url); url = null; };
    try {
      // The whole clip is loaded first, so the browser can jump straight to the words.
      const res = await fetch(from);
      if (!res.ok || gone.current) return done();
      url = URL.createObjectURL(await res.blob());
      const a = new Audio(url);
      el.current = a;
      const to = end === null ? Infinity : end + 0.35;
      await new Promise<void>((ok, no) => { a.onloadedmetadata = () => ok(); a.onerror = no; });
      a.currentTime = Math.max(0, (start ?? 0) - 0.25);
      a.ontimeupdate = () => { if (a.currentTime >= to) a.pause(); };
      a.onpause = a.onended = done;
      if (gone.current) return done();
      await a.play();
    } catch {
      done();
    }
  };
  return <Button variant="secondary" size="icon" className="size-12 rounded-full print:hidden" aria-label={on ? stopLabel : label} onClick={() => void toggle()}>{on ? <Square className="size-4 fill-current" /> : <Play className="size-5 fill-current" />}</Button>;
}
