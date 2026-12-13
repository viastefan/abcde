import { NextResponse } from "next/server";
import { objectIcon } from "@/lib/objecticon";

/** Icon zur Objekt-Bezeichnung (Tabler Icons, MIT). Öffentliche Daten,
 *  keine Anmeldung nötig; das Ergebnis hängt nur vom Namen ab. */
export async function GET(req: Request) {
  const name = (new URL(req.url).searchParams.get("name") || "").slice(0, 120);
  const icon = objectIcon(name);
  return NextResponse.json(icon, {
    headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" },
  });
}
