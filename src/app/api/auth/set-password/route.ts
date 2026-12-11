import { NextResponse } from "next/server";

/**
 * Passwörter gibt es nicht mehr: Die Anmeldung läuft passwortlos per
 * E-Mail-Code. Der Endpunkt bleibt als ehrliche Antwort bestehen,
 * damit alte Clients keinen toten Fehler sehen.
 */
export async function POST() {
  return NextResponse.json(
    { error: "Passwörter gibt es bei Schifta nicht mehr — die Anmeldung läuft per E-Mail-Code.", codeLogin: true },
    { status: 410 },
  );
}
