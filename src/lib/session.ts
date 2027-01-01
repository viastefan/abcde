import { cookies } from "next/headers";
import { actingUser } from "./acting";
import { findUser, readSessionToken, rememberDemo, SESSION_COOKIE } from "./auth";
import { sessionExists, touchDeviceSession } from "./sessions";
import type { SessionUser } from "./types";

/**
 * Aktuell eingeloggter Nutzer aus dem Session-Cookie (Server-Seite).
 * Zusätzlich Epochen-Abgleich: Das Abmelden erhöht die Session-Epoche des
 * Kontos serverseitig — jedes vorher ausgestellte Token wird damit
 * ungültig (echter Widerruf statt nur Cookie-Löschen im Browser).
 */
export async function currentUser(): Promise<SessionUser | null> {
  const acting = actingUser();
  if (acting) {
    const known = await findUser(acting.email);
    return known && !known.blockedAt ? { ...acting, role: known.role, name: known.name } : null;
  }
  const jar = await cookies();
  const session = readSessionToken(jar.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  let stored = await findUser(session.email);
  // Beispiel-Konten werden beim Neu-Füllen eines Raums neu geschrieben; die Ablage liefert sie dann für
  // Sekunden nicht. Ohne Nachfassen flog die Demo mit „Bitte melde dich neu an." raus (Android-Prüfstand 23.12.2026).
  for (let i = 0; !stored && session.demo && i < 5; i++) {
    await new Promise((r) => setTimeout(r, 500));
    stored = await findUser(session.email).catch(() => null);
  }
  if (!stored || stored.blockedAt) return null;
  if (session.demo) rememberDemo(stored);
  // Beispiel-Konten teilen sich mehrere Besucher: meldet sich einer ab, bleiben die anderen drin.
  if (!session.demo && (stored.sessionEpoch || 0) !== (session.epoch || 0)) return null;
  // Geräte-Sitzung: Trägt das Token eine sid, muss der Datensatz
  // existieren — gelöscht (Gerät abgemeldet) heißt ausgeloggt.
  // Demo-Sitzungen und Alt-Tokens ohne sid bleiben davon unberührt.
  if (session.sid && !session.demo) {
    if (!(await sessionExists(session.email, session.sid))) return null;
    void touchDeviceSession(session.email, session.sid);
  }
  // Logik-Fix (Final-Push 11.12.2026): Die ROLLE kommt aus dem
  // gespeicherten Konto, nicht aus dem Token. Das Token wird bei der
  // Registrierung mit Rolle „lead" ausgestellt; tritt das Konto danach
  // einer fremden Firma bei, setzt der Beitritt die gespeicherte Rolle
  // auf „solo" und stellt ein neues Cookie aus — ein Client mit dem
  // alten Cookie (oder ein vergessenes Zweitgerät) behielt sonst die
  // Owner-Rolle und sah z. B. seine Aufgaben nicht (Firmen-Zweig ohne
  // eigene Firma = leere Liste). Der Datensatz ist die Wahrheit.
  return { ...session, role: stored.role, name: stored.name };
}
