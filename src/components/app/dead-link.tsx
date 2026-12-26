import { COPY, LANG_ORDER } from "@/lib/i18n";

export const DeadLinkScreen = () => (
  <main className="mx-auto grid min-h-dvh max-w-md content-center gap-3 p-6">
    <p className="text-xl font-bold text-primary">Pakkiboli</p>
    {LANG_ORDER.map((l) => <p key={l} lang={l === "od" ? "or" : l} className="text-lg">{COPY[l].deadLink}</p>)}
  </main>
);
