import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { currentUser } from "@/lib/session";

/**
 * Sitzungs-Status für die Website-Kopfzeile (Stefan, 16:47 Uhr —
 * Header wie forma.si): ausgeloggt → 401 (Header zeigt den
 * Start-Button), eingeloggt → Name/E-Mail/Avatar für das runde
 * Profilbild + Konto-Menü. Keine sensiblen Daten, nur Anzeige-Felder.
 */
export async function GET() {
  const session = await currentUser().catch(() => null);
  if (!session) {
    // Gast ist kein Fehler: 200 mit user null, damit Besucher der
    // Website keinen roten Konsolen-Fehler je Seite erzeugen.
    return NextResponse.json({ user: null }, { headers: { "Cache-Control": "no-store" } });
  }
  const stored = await findUser(session.email).catch(() => null);
  return NextResponse.json({
    user: {
      name: stored?.name || session.name || session.email,
      email: session.email,
      avatarUrl: stored?.avatarUrl || null,
      role: stored?.role || session.role,
      // Eigene Ordnung von „Heute" gleich mitgeben: spart den Apps eine Anfrage beim Öffnen.
      home: stored?.home || null,
    },
  });
}
