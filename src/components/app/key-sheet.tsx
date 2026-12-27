"use client";

import { Copy as CopyIcon, KeyRound, Send } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { errorText, type Copy } from "@/lib/i18n";
import type { AppState } from "@/lib/server";
import { useWide } from "./use-wide";

/** Gives the worker a secret number that opens their record on another phone. It is shown only once. */
export function KeySheet({ open, state, copy: c, onClose, onState }: { open: boolean; state: AppState; copy: Copy; onClose: () => void; onState: (s: AppState) => void }) {
  const wide = useWide();
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shown = code?.replace(/(\d{4})(?=\d)/g, "$1 ");
  const text = code ? `Pakkiboli. ${c.yourNumber}: ${shown}\n${location.origin}/open?l=${state.lang}#${code}` : "";

  async function make() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/key", { method: "POST" });
      const body = await res.json();
      if (!res.ok) setError(errorText(c, body.error));
      else { setCode(body.code); onState(body.state); }
    } catch {
      setError(c.e_offline);
    } finally {
      setBusy(false);
    }
  }
  const copy = () => navigator.clipboard.writeText(text).then(() => toast.success(c.copied), () => {});
  const send = () => (navigator.share ? navigator.share({ text }).catch(() => {}) : window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener"));

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) { setCode(null); setError(null); onClose(); } }}>
      <SheetContent side={wide ? "right" : "bottom"} className={`gap-0 overflow-y-auto px-5 pb-6 ${wide ? "w-full sm:max-w-md" : "max-h-[85dvh] rounded-t-2xl"}`}>
        <SheetHeader className="px-0 pt-5 pr-10">
          <SheetTitle className="text-2xl">{code ? c.yourNumber : c.keepSafe}</SheetTitle>
          <SheetDescription className="text-lg text-foreground">{code ? c.numberWarn : c.keepWhy}</SheetDescription>
        </SheetHeader>
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3">
          {code ? (
            <>
              <p className="rounded-lg bg-muted p-4 text-center text-3xl font-bold tracking-wide tabular-nums select-all">{shown}</p>
              <Button className="h-auto min-h-14 py-2 text-lg font-semibold whitespace-normal" onClick={() => void send()}><Send className="size-5" />{c.sendSelf}</Button>
              <Button variant="ghost" className="h-12 text-base" onClick={() => void copy()}><CopyIcon className="size-5" />{c.copyLink}</Button>
            </>
          ) : (
            <>
              {state.hasKey && <p className="text-lg font-semibold">{c.newWarn}</p>}
              {error && <p role="alert" className="font-semibold text-brick">{error}</p>}
              <Button disabled={busy} className="h-auto min-h-14 py-2 text-lg font-semibold whitespace-normal" onClick={() => void make()}><KeyRound className="size-5" />{state.hasKey ? c.newNumber : c.makeNumber}</Button>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
