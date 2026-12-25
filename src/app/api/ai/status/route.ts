/** Ist Nello mit dem Sprachmodell verbunden? Nur ja/nein und der Weg; Ergebnis gilt fünf Minuten. */
import { NextResponse } from "next/server";
import { probePlatform } from "@/lib/ai/config";

export const dynamic = "force-dynamic";
let last: { at: number; value: Awaited<ReturnType<typeof probePlatform>> } | null = null;

export async function GET() {
  if (!last || Date.now() - last.at > 5 * 60_000) last = { at: Date.now(), value: await probePlatform() };
  return NextResponse.json(last.value, { headers: { "Cache-Control": "public, s-maxage=300" } });
}
