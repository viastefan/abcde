import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";

/**
 * Google-Maps-Konfiguration für die App-Karte: Der Key bleibt eine
 * reine Env-Stelle (GOOGLE_MAPS_API_KEY, alternativ
 * NEXT_PUBLIC_GOOGLE_MAPS_API_KEY). Nur angemeldete Nutzer bekommen
 * ihn ausgeliefert (Maps-JS-Keys sind zusätzlich per Referrer im
 * Google-Cloud-Projekt zu beschränken). Fehlt der Key, meldet die
 * Route ehrlich available:false — die App zeigt dann die eingebaute
 * LightMap als Rückfall.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const key = process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";
  if (!key) return NextResponse.json({ available: false });
  return NextResponse.json({ available: true, key });
}
