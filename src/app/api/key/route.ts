import { NextResponse } from "next/server";
import { newKey } from "@/lib/record-key";
import { appState, requireWorker, route, sameSite, thisSession } from "@/lib/server";
import { spend } from "@/lib/limits";

/** Makes a new secret number. It is shown once and only its hash is kept. */
export const POST = route(async (d) => {
  await sameSite();
  const w = await requireWorker(d);
  await spend(d, "keys_per_worker", w.id);
  const code = await newKey(d, w.id, await thisSession());
  return NextResponse.json({ code, state: await appState(d, w) }, { headers: { "cache-control": "no-store" } });
});
