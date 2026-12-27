import type { Metadata } from "next";
import { OpenRecord } from "@/components/app/open-record";
import { isLang } from "@/lib/types";

export const metadata: Metadata = { title: "Pakkiboli", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ searchParams }: { searchParams: Promise<{ l?: string }> }) {
  const { l } = await searchParams;
  return <OpenRecord lang={isLang(l) ? l : "od"} />;
}
