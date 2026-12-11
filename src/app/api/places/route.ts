import { NextResponse } from "next/server";
import { searchPlaces } from "@/lib/places";
import { currentUser } from "@/lib/session";

/**
 * Ortssuche für die Einsatzort-Auswahl (PLZ/Ort → echte Ortsdaten mit
 * Koordinaten). Nur eingeloggt — die Daten selbst sind offen
 * (GeoNames, CC BY 4.0), die Route gehört aber zum App-Bereich.
 */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const q = new URL(req.url).searchParams.get("q") || "";
  return NextResponse.json({ results: searchPlaces(q, 8) });
}
