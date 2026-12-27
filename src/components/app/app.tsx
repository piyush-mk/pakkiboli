"use client";

import { useEffect, useState } from "react";
import { COPY } from "@/lib/i18n";
import type { AppState } from "@/lib/server";
import type { Lang } from "@/lib/types";
import { Home } from "./home";
import { Setup } from "./setup";
import { OpenRecord } from "./open-record";
import { LanguageScreen } from "./language-screen";

export function App({ initial }: { initial: AppState | null }) {
  const [state, setState] = useState(initial);
  const [lang, setLang] = useState<Lang | null>(initial?.lang ?? null);
  const [adding, setAdding] = useState(false);
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    if (lang) document.documentElement.lang = lang === "od" ? "or" : lang;
  }, [lang]);

  if (state && lang && adding) return <Setup add lang={lang} copy={COPY[lang]} onBack={() => setAdding(false)} onDone={(s) => { setState(s); setAdding(false); }} />;
  if (state && lang) return <Home key={state.jobId} onAdd={() => setAdding(true)} state={state} setState={(s) => { setState(s); setLang(s.lang); }} />;
  if (!lang) return <LanguageScreen onPick={setLang} />;
  if (opening) return <OpenRecord lang={lang} onBack={() => setOpening(false)} />;
  return <Setup lang={lang} copy={COPY[lang]} onHave={() => setOpening(true)} onBack={() => setLang(null)} onDone={setState} />;
}
