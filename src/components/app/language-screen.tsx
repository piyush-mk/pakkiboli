"use client";

import { COPY, LANG_ORDER, NATIVE } from "@/lib/i18n";
import type { Lang } from "@/lib/types";

export function LanguageScreen({ onPick }: { onPick: (l: Lang) => void }) {
  return (
    <main className="on-tarp grid min-h-dvh bg-panel text-white wide:grid-cols-2">
      <div className="flex flex-col justify-end p-6 pt-14 wide:justify-center wide:p-10 xl:p-16">
        <h1 className="text-5xl tracking-tight xl:text-7xl">Pakkiboli</h1>
        <p className="mt-3 max-w-[24ch] text-xl text-white/85 xl:text-2xl">{COPY.od.tagline}</p>
      </div>
      <ul className="grid grid-cols-2 content-end gap-2 p-4 pb-8 wide:content-center wide:gap-3 wide:p-10 xl:p-16">
        {LANG_ORDER.map((l) => (
          <li key={l}>
            <button lang={l === "od" ? "or" : l} onClick={() => onPick(l)} className="h-24 w-full rounded-lg bg-card px-4 text-left text-2xl font-semibold text-foreground transition-colors hover:bg-haldi hover:text-ink active:bg-haldi active:text-ink">
              {NATIVE[l]}
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
