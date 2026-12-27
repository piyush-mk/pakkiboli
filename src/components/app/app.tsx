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
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    if (lang) document.documentElement.lang = lang === "od" ? "or" : lang;
  }, [lang]);

  if (state && lang) return <Home state={state} setState={(s) => { setState(s); setLang(s.lang); }} />;
  if (!lang) return <LanguageScreen onPick={setLang} />;
  if (opening) return <OpenRecord lang={lang} onBack={() => setOpening(false)} />;
  return <Setup lang={lang} copy={COPY[lang]} onHave={() => setOpening(true)} onBack={() => setLang(null)} onDone={setState} />;
}
