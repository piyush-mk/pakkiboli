import { NextResponse } from "next/server";
import { appState, requireWorker, route } from "@/lib/server";

export const dynamic = "force-dynamic";
export const GET = route(async (d) => NextResponse.json(await appState(d, await requireWorker(d))));
