import type { Metadata } from "next";
import { DeadLinkScreen } from "@/components/app/dead-link";
import { factLine } from "@/components/app/facts";
import { ClipButton, RecordTools } from "@/components/app/record-tools";
import { Standing } from "@/components/app/standing";
import { formatDate, indiaDate } from "@/lib/dates";
import { inLanguage } from "@/lib/statements";
import { db } from "@/lib/db";
import { money } from "@/lib/format";
import { COPY } from "@/lib/i18n";
import { quickName } from "@/lib/names";
import { PHRASES } from "@/lib/phrases";
import { DeadLink, openShare, readShared } from "@/lib/shares";
import { isLang } from "@/lib/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pakkiboli", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ l?: string | string[] }> }) {
  const [{ token }, { l }] = await Promise.all([params, searchParams]);
  const d = await db();
  let o;
  try {
    o = await openShare(d, token, "case");
  } catch (e) {
    if (e instanceof DeadLink) return <DeadLinkScreen />;
    throw e;
  }
  const lang = isLang(l) ? l : o.workerLang;
  const c = COPY[lang];
  const loc = PHRASES[lang].locale;
  const s = await readShared(d, o, lang);
  const b = s.balance;
  const told = await Promise.all(s.statements.map(async (x) => ({ s: x, text: await inLanguage(d, x, lang) })));
  return (
    <main lang={lang === "od" ? "or" : lang} className="mx-auto max-w-3xl px-5 py-6 print:max-w-none print:p-0 print:text-[11pt]">
      <RecordTools lang={lang} />
      <p className="mt-6 font-bold text-primary print:mt-0">Pakkiboli</p>
      <h1 className="text-3xl">{c.caseTitle}</h1>
      <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-lg">
        <Row k={c.workerIs} v={quickName(s.workerName ?? "", lang)} />
        <Row k={c.contractorIs} v={[s.job.contractorName, s.job.contractorPhone, s.job.site].filter(Boolean).join(", ")} />
        <Row k={c.perDay} v={(s.job.rates ?? []).map((r, i) => `${money(r.ratePaise)}${i ? ` (${formatDate(r.from, "dayMonth", loc)} ${c.sinceDay})` : ""}`).join(", ") || money(s.job.ratePaise)} />
        <Row k={c.madeOn} v={`${formatDate(s.today, "dayMonth", loc)} ${s.today.slice(0, 4)}`} />
      </dl>

      <section className="mt-7 border-y-2 border-foreground py-4">
        <p className="flex flex-wrap items-baseline gap-x-3"><span className="text-5xl font-bold tabular-nums">{money(Math.abs(b.duePaise))}</span><span className="text-xl font-semibold">{b.duePaise > 0 ? c.due : b.duePaise < 0 ? c.extra : c.nothingDue}</span></p>
        <p className="mt-2 text-lg">{c.worked} {b.daysWorked}. {c.earned} {money(b.earnedPaise)}. {c.wages} {money(b.paidPaise)}. {c.advance} {money(b.advancePaise)}.</p>
        {b.openingPaise !== 0 && <p className="mt-1 text-lg">{b.openingPaise > 0 ? c.oldMoney : c.oldTook}: {money(Math.abs(b.openingPaise))}. <span className="text-muted-foreground">{c.oldNote}</span></p>}
        {b.unpricedOvertimeHours > 0 && <p className="mt-1">{c.noOvertimeRate}</p>}
      </section>

      <ol className="mt-3 divide-y">
        {s.days.map((x) => (
          <li key={x.eventId} className="grid gap-x-5 gap-y-1 py-3.5 break-inside-avoid sm:grid-cols-[11rem_1fr_auto] print:grid-cols-[11rem_1fr]">
            <p className="font-bold">{formatDate(x.date, "full", loc)}</p>
            <div>
              <p className="text-lg print:text-[11pt]">{factLine(x, c)}</p>
              {x.theirs && <p>{c.theySay}: {factLine(x.theirs, c)}</p>}
              {x.paper && <p className="text-muted-foreground">{c.fromPaper}</p>}
              <Standing status={x.status} copy={c} className="mt-1" />
            </div>
            {o.withAudio && x.sources.day && <ClipButton url={`/api/shared-clip/${token}/${x.sources.day.clipId}`} start={null} end={null} label={`${c.hearWords}: ${formatDate(x.date, "dayMonth", loc)}`} stopLabel={c.stopSound} />}
          </li>
        ))}
      </ol>

      {told.length > 0 && (
        <section className="mt-6 border-t-2 border-foreground pt-4">
          <h2 className="text-2xl">{c.inWords}</h2>
          <ul className="divide-y">
            {told.map(({ s: t, text }) => (
              <li key={t.id} className="grid gap-x-5 gap-y-2 py-4 break-inside-avoid sm:grid-cols-[1fr_auto]">
                <div className="grid gap-2">
                  <p className="text-muted-foreground">{formatDate(indiaDate(new Date(t.at)), "full", loc)}</p>
                  {text && <><p className="text-lg print:text-[11pt]">{text}</p><p className="text-sm text-muted-foreground">{c.byComputer}</p></>}
                  <p lang={t.lang === "od" ? "or" : t.lang} className={text ? "border-l-4 border-border pl-3" : "text-lg print:text-[11pt]"}>{t.text}</p>
                </div>
                {o.withAudio && <ClipButton url={`/api/shared-clip/${token}/${t.source.clipId}`} start={null} end={null} label={c.hearWords} stopLabel={c.stopSound} />}
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="mt-6 grid gap-2 border-t pt-4 text-muted-foreground">
        <p>{c.caseNote}</p>
        <p className={s.intact ? "" : "font-semibold text-brick"}>{s.intact ? c.recordOk : c.recordBad}</p>
        <p className="text-sm [overflow-wrap:anywhere]">SHA-256 {s.lastHash}</p>
      </footer>
    </main>
  );
}

const Row = ({ k, v }: { k: string; v: string }) => (<><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold">{v}</dd></>);
