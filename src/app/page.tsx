import { App } from "@/components/app/app";
import { db } from "@/lib/db";
import { appState, currentWorker } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function Page() {
  const d = await db();
  const w = await currentWorker(d);
  return <App initial={w ? await appState(d, w) : null} />;
}
