"use client";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-sm content-center gap-4 p-6">
      <h1 className="text-2xl">ଖୋଲିଲା ନାହିଁ। नहीं खुला। Couldn&apos;t open.</h1>
      <Button size="lg" className="h-13 text-lg" onClick={reset}>ପୁଣି ଚେଷ୍ଟା / फिर कोशिश / Try again</Button>
    </main>
  );
}
