"use client";

import { Languages } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { COPY, LANG_ORDER, NATIVE } from "@/lib/i18n";
import type { Lang } from "@/lib/types";

export function Settings({ lang, disabled, onLang }: { lang: Lang; disabled?: boolean; onLang: (l: Lang) => void }) {
  const c = COPY[lang];
  const { theme = "system", setTheme } = useTheme();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="h-12 gap-2 bg-card px-4 text-base" aria-label={`${c.settings}: ${NATIVE[lang]}`} disabled={disabled}>
          <Languages className="size-5" />{NATIVE[lang]}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-[80dvh] min-w-56 overflow-y-auto">
        <DropdownMenuLabel className="text-base">{c.language}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={lang} onValueChange={(l) => onLang(l as Lang)}>
          {LANG_ORDER.map((l) => <DropdownMenuRadioItem key={l} value={l} lang={l === "od" ? "or" : l} className="h-11 text-lg">{NATIVE[l]}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-base">{c.look}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
          {([["light", c.light], ["dark", c.dark], ["system", c.auto]] as const).map(([v, label]) => <DropdownMenuRadioItem key={v} value={v} className="h-11 text-lg">{label}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
