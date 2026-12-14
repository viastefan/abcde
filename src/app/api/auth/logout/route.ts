import { NextResponse } from "next/server";
import { clearCookieHeader, findUser, saveUser } from "@/lib/auth";
import { revokeDeviceSession } from "@/lib/sessions";
import { currentUser } from "@/lib/session";

/**
 * Abmelden beendet NUR dieses Gerät (Stefan, 14.12.2026: „Das ist mir
 * wieder rausgeschmissen"): Das Cookie wird gelöscht und die Geräte-Sitzung
 * (sid) serverseitig widerrufen — ein kopiertes Token dieses Geräts ist
 * damit tot, die anderen Geräte der Person bleiben angemeldet. Nur
 * Alt-Tokens ohne sid fallen auf den alten Weg zurück (Epoche erhöhen).
 * „Überall abmelden" läuft über die Geräte-Liste (revokeOtherSessions).
 */
export async function POST() {
  const me = await currentUser();
  if (me && !me.demo) {
    if (me.sid) {
      await revokeDeviceSession(me.email, me.sid);
    } else {
      const stored = await findUser(me.email);
      if (stored) {
        stored.sessionEpoch = (stored.sessionEpoch || 0) + 1;
        await saveUser(stored);
      }
    }
  }
  return NextResponse.json({ ok: true }, { headers: { "Set-Cookie": clearCookieHeader() } });
}
