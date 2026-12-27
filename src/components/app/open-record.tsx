"use client";

import { ArrowLeft, KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { COPY, errorText } from "@/lib/i18n";
import type { Lang } from "@/lib/types";

/** Types the secret number, or takes it from the link the worker sent to themselves. */
export function OpenRecord({ lang, onBack }: { lang: Lang; onBack?: () => void }) {
  const c = COPY[lang];
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const fromLink = location.hash.slice(1);
    if (!/^\d{12}$/.test(fromLink)) return;
    // The number sits after the #, so it never reaches the server's logs. Take it out of the address bar too.
    history.replaceState(null, "", location.pathname + location.search);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCode(fromLink.replace(/(\d{4})(?=\d)/g, "$1 "));
  }, []);

  async function open(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/open", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) });
      if (res.ok) return location.replace("/");
      setError(errorText(c, (await res.json()).error));
    } catch {
      setError(c.e_offline);
    }
    setBusy(false);
  }

  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-start gap-6 p-6">
      <div className="flex min-h-12 items-center justify-between">
        <p className="text-xl font-bold text-primary">Pakkiboli</p>
        {onBack && <Button variant="ghost" className="h-12 text-base" onClick={onBack}><ArrowLeft className="size-5" />{c.back}</Button>}
      </div>
      <form onSubmit={open} noValidate className="grid gap-4">
        <h1 className="text-3xl">{c.openIt}</h1>
        <div className="grid gap-2">
          <Label htmlFor="record-code" className="text-lg font-normal">{c.typeNumber}</Label>
          <Input id="record-code" value={code} onChange={(e) => { setCode(e.target.value); setError(null); }} inputMode="numeric" autoComplete="off" maxLength={20} aria-invalid={!!error} className="h-16 px-4 text-2xl tracking-wider tabular-nums md:text-2xl" />
        </div>
        {error && <p role="alert" className="font-semibold text-brick">{error}</p>}
        <Button type="submit" disabled={busy || !code.trim()} className="h-auto min-h-14 py-2 text-lg font-semibold whitespace-normal"><KeyRound className="size-5" />{c.openIt}</Button>
      </form>
    </main>
  );
}
