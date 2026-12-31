import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { avatarUrlOf, makeFromName } from "@/lib/avatar/byname";
import { currentUser } from "@/lib/session";

/**
 * Sitzungs-Status für die Website-Kopfzeile (Stefan, 16:47 Uhr —
 * Header wie forma.si): ausgeloggt → 401 (Header zeigt den
 * Start-Button), eingeloggt → Name/E-Mail/Avatar für das runde
 * Profilbild + Konto-Menü. Keine sensiblen Daten, nur Anzeige-Felder.
 */
export async function GET() {
  let session;
  try {
    session = await currentUser();
  } catch {
    // Die Ablage antwortet gerade nicht. „Gast" wäre hier falsch: die Apps meldeten daraufhin alle ab (A2, Stefan, 29.12.2026, 00:17:
    // „Manchmal werd ich einfach aus der App geworfen"). Mit 503 bleiben sie angemeldet und fragen später noch einmal.
    return NextResponse.json({ error: "Gerade nicht erreichbar. Bitte versuch es gleich noch einmal.", reason: "later" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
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
      // Der erste Avatar aus dem Namen (lib/avatar/byname). Ist er noch das Bild, hat die Person keins gewählt: die App fragt dann einmal.
      avatarGuess: stored?.avatarAuto ? avatarUrlOf(makeFromName(stored.name || "")) : null,
      role: stored?.role || session.role,
      // Eigene Ordnung von „Heute" gleich mitgeben: spart den Apps eine Anfrage beim Öffnen.
      home: stored?.home || null,
    },
  });
}
