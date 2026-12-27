"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { errorText, type Copy } from "@/lib/i18n";
import { useWide } from "./use-wide";

/** Asks once more before the worker's whole record is deleted. */
export function EraseSheet({ open, copy: c, onClose }: { open: boolean; copy: Copy; onClose: () => void }) {
  const wide = useWide();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function erase() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/erase", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: true }) });
      // The buttons stay disabled while the page is replaced.
      if (res.ok) return location.replace("/");
      setError(errorText(c, (await res.json()).error));
    } catch {
      setError(c.e_offline);
    }
    setBusy(false);
  }

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) { setError(null); onClose(); } }}>
      <SheetContent side={wide ? "right" : "bottom"} className={`gap-0 overflow-y-auto px-5 pb-6 ${wide ? "w-full sm:max-w-md" : "max-h-[85dvh] rounded-t-2xl"}`}>
        <SheetHeader className="px-0 pt-5 pr-10">
          <SheetTitle className="text-2xl">{c.deleteMine}</SheetTitle>
          <SheetDescription className="text-lg text-foreground">{c.deleteWhat}</SheetDescription>
        </SheetHeader>
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3">
          {error && <p role="alert" className="font-semibold text-brick">{error}</p>}
          <Button variant="destructive" disabled={busy} className="h-auto min-h-14 py-2 text-lg font-semibold whitespace-normal" onClick={() => void erase()}><Trash2 className="size-5" />{c.deleteYes}</Button>
          <Button variant="outline" className="h-auto min-h-14 py-2 text-lg whitespace-normal" onClick={() => { setError(null); onClose(); }}>{c.cancel}</Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
