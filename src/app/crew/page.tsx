import type { Metadata } from "next";
import { Crew } from "@/components/app/crew";
import { isLang } from "@/lib/types";

export const metadata: Metadata = { title: "Pakkiboli", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Page({ searchParams }: { searchParams: Promise<{ l?: string | string[] }> }) {
  const { l } = await searchParams;
  return <Crew lang={isLang(l) ? l : "en"} />;
}
