import type { Metadata } from "next";
import { Contractor } from "@/components/app/contractor";
import { DeadLinkScreen } from "@/components/app/dead-link";
import { db } from "@/lib/db";
import { DeadLink, forContractor, openShare, readShared } from "@/lib/shares";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pakkiboli", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const d = await db();
  try {
    const o = await openShare(d, token, "contractor");
    return <Contractor token={token} lang={o.workerLang} initial={forContractor(await readShared(d, o, o.workerLang))} />;
  } catch (e) {
    if (e instanceof DeadLink) return <DeadLinkScreen />;
    throw e;
  }
}
