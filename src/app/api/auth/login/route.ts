import { NextResponse } from "next/server";

/**
 * Passwort-Login ABGESCHAFFT (Stefan, 11.12.2026): Die Anmeldung
 * läuft nur noch per E-Mail + Einmal-Code (/api/auth/code/…) oder
 * per Google/Apple. Diese Route bleibt als ehrliche Wegweisung
 * bestehen, damit alte Clients/Links eine klare Antwort bekommen
 * statt eines stillen Fehlers.
 */
export async function POST() {
  return NextResponse.json(
    {
      error:
        "Anmeldung per Passwort gibt es nicht mehr — fordere einen Anmelde-Code per E-Mail an.",
      codeLogin: true,
    },
    { status: 410 },
  );
}
