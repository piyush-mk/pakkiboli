"use client";

import { Copy as CopyIcon, FileText, MessageCircle, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { errorText, type Copy } from "@/lib/i18n";
import type { AppState } from "@/lib/server";
import { useWide } from "./use-wide";

/** Asks for the worker's name the first time, then makes a private link to send. */
export function ShareSheet({ kind, state, copy: c, onClose, onName }: { kind: "contractor" | "case" | null; state: AppState; copy: Copy; onClose: () => void; onName: (n: string) => void }) {
  const wide = useWide();
  return (
    <Sheet open={!!kind} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side={wide ? "right" : "bottom"} className={`gap-0 overflow-y-auto px-5 pb-6 ${wide ? "w-full sm:max-w-md" : "max-h-[85dvh] rounded-t-2xl"}`}>
        {kind && <Body key={kind} kind={kind} state={state} copy={c} onName={onName} />}
      </SheetContent>
    </Sheet>
  );
}

function Body({ kind, state, copy: c, onName }: { kind: "contractor" | "case"; state: AppState; copy: Copy; onName: (n: string) => void }) {
  const [name, setName] = useState(state.workerName ?? "");
  const [voice, setVoice] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const phone = state.job.contractorPhone;
  const text = url ? `${c.cIntro.replace("{n}", name)} ${c.cAsk} ${url}` : "";

  async function make(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return setError(c.needName);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/share", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, name, withAudio: voice }) });
      const body = await res.json();
      if (!res.ok) return setError(errorText(c, body.error));
      onName(name.trim());
      if (kind === "case") return router.push(`${body.path}?l=${state.lang}`);
      setUrl(location.origin + body.path);
    } catch {
      setError(c.e_offline);
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    if (navigator.share) return void navigator.share({ text }).catch(() => {});
    await copy();
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url!);
      toast.success(c.copied);
    } catch {
      window.getSelection()?.selectAllChildren(document.getElementById("share-url")!);
    }
  }

  return (
    <>
      <SheetHeader className="px-0 pt-5 pr-10">
        <SheetTitle className="text-2xl">{kind === "case" ? c.caseFile : c.askContractor}</SheetTitle>
        <SheetDescription className="text-lg text-foreground">{kind === "case" ? c.caseHelp : c.contractorSees}</SheetDescription>
      </SheetHeader>
      {url ? (
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-3">
          <p id="share-url" className="rounded-md bg-muted p-3 [overflow-wrap:anywhere]">{url}</p>
          {phone && <Button asChild className="h-auto min-h-14 py-2 text-lg font-semibold whitespace-normal"><a href={`https://wa.me/91${phone}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="size-5" />{c.sendWhatsapp}</a></Button>}
          <Button variant={phone ? "outline" : "default"} className="h-auto min-h-14 py-2 text-lg font-semibold whitespace-normal" onClick={() => void send()}><Send className="size-5" />{c.sendLink}</Button>
          <Button variant="ghost" className="h-12 text-base" onClick={() => void copy()}><CopyIcon className="size-5" />{c.copyLink}</Button>
        </div>
      ) : (
        <form onSubmit={make} noValidate className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="worker-name" className="text-base font-semibold">{c.yourName}</Label>
            <Input id="worker-name" value={name} onChange={(e) => { setName(e.target.value); setError(null); }} maxLength={80} autoComplete="name" aria-invalid={!!error} className="h-14 px-4 text-xl md:text-xl" />
          </div>
          {kind === "case" && (
            <label className="flex min-h-12 items-center gap-3 text-lg"><input type="checkbox" checked={voice} onChange={(e) => setVoice(e.target.checked)} className="size-6 accent-(--primary)" />{c.withVoice}</label>
          )}
          {error && <p role="alert" className="font-semibold text-brick">{error}</p>}
          <Button type="submit" disabled={busy} className="h-auto min-h-14 py-2 text-lg font-semibold whitespace-normal">{kind === "case" ? <FileText className="size-5" /> : <Send className="size-5" />}{kind === "case" ? c.next : c.makeLink}</Button>
        </form>
      )}
    </>
  );
}
