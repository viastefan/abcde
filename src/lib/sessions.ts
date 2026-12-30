import { randomUUID } from "crypto";
import { createSessionToken, sessionCookieHeader } from "./auth";
import { deleteJson, getJson, listJson, putJson, updateJson } from "./store";
import type { SessionUser, StoredUser } from "./types";

/**
 * Geräte-Sitzungen (Stefan, 11.12.2026): „Immer an" — wer angemeldet
 * ist, BLEIBT angemeldet. Jede Anmeldung erzeugt serverseitig einen
 * Sitzungs-Datensatz (Gerät, Zeitpunkte); das Token trägt die
 * Sitzungs-ID (sid). Widerruf = Datensatz löschen → das Token ist
 * beim nächsten Request tot (currentUser prüft die sid). Tokens OHNE
 * sid (Altbestand) bleiben gültig; die alte Epoche bleibt als
 * Notaus für „überall abmelden" bestehen. Stille Verlängerung:
 * Die Middleware rotiert das Token (30-Tage-Fenster gleitet weiter),
 * die sid bleibt dabei erhalten.
 */
export type DeviceSession = {
  sid: string;
  email: string;
  device: string;
  createdAt: string;
  lastSeenAt: string;
};

const prefix = (email: string) => `tmax/sessions/${encodeURIComponent(email.toLowerCase())}/`;
const path = (email: string, sid: string) => `${prefix(email)}${sid}.json`;

/** Geräte-Bezeichnung aus dem User-Agent — kurz und menschlich. */
export function deviceLabel(ua: string | null | undefined): string {
  const s = String(ua || "");
  // Die eigenen Apps nennen sich selbst.
  if (/Schifta-Android/.test(s) && !/Chrome\//.test(s)) return "Android · App";
  if (/CFNetwork/.test(s) && /Darwin/.test(s)) return "iPhone · App";
  const os = /iPhone/.test(s)
    ? "iPhone"
    : /iPad/.test(s)
      ? "iPad"
      : /Android/.test(s)
        ? "Android"
        : /Macintosh|Mac OS/.test(s)
          ? "Mac"
          : /Windows/.test(s)
            ? "Windows-PC"
            : /Linux/.test(s)
              ? "Linux"
              : "Gerät";
  const browser = /Edg\//.test(s)
    ? "Edge"
    : /Chrome\//.test(s)
      ? "Chrome"
      : /Firefox\//.test(s)
        ? "Firefox"
        : /Safari\//.test(s)
          ? "Safari"
          : "Browser";
  return `${os} · ${browser}`;
}

export async function createDeviceSession(
  user: StoredUser,
  ua: string | null | undefined,
): Promise<{ token: string; cookie: string; sid: string }> {
  const sid = randomUUID();
  const now = new Date().toISOString();
  await putJson(path(user.email, sid), {
    sid,
    email: user.email.toLowerCase(),
    device: deviceLabel(ua),
    createdAt: now,
    lastSeenAt: now,
  } satisfies DeviceSession);
  const sessionUser: SessionUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    epoch: user.sessionEpoch || 0,
    sid,
  };
  const token = createSessionToken(sessionUser);
  return { token, cookie: sessionCookieHeader(token), sid };
}

export async function listDeviceSessions(email: string): Promise<DeviceSession[]> {
  const all = await listJson<DeviceSession>(prefix(email));
  return all.sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
}

/**
 * Gibt es diese Geräte-Sitzung noch? Gezielt gelesen, nicht über die Liste (Stefan, 29.12.2026: „manchmal werd ich
 * einfach aus der App geworfen"): eine Liste kann einen frischen Datensatz kurz nicht zeigen, und ein einziges falsches
 * Nein meldet die App ab. Fehlt der Datensatz, sehen wir nach einem Moment noch einmal nach. Ein Fehler des Speichers
 * wirft und endet als Serverfehler, nie als Abmeldung. Nebenbei liest das eine Zeile statt aller Sitzungen der Person.
 */
export async function sessionExists(email: string, sid: string): Promise<boolean> {
  if (await getJson<DeviceSession>(path(email, sid))) return true;
  await new Promise((r) => setTimeout(r, 250));
  return Boolean(await getJson<DeviceSession>(path(email, sid)));
}

export async function revokeDeviceSession(email: string, sid: string): Promise<void> {
  await deleteJson(path(email, sid));
}

export async function revokeOtherSessions(email: string, keepSid?: string): Promise<void> {
  const all = await listDeviceSessions(email);
  for (const s of all) {
    if (s.sid !== keepSid) await deleteJson(path(email, s.sid));
  }
}

/** lastSeen pflegen — gedrosselt (nur schreiben, wenn > 15 Min. alt). */
export async function touchDeviceSession(email: string, sid: string): Promise<void> {
  const p = path(email, sid);
  await updateJson<DeviceSession>(p, (cur) => {
    if (!cur) return undefined;
    if (Date.now() - new Date(cur.lastSeenAt).getTime() < 15 * 60 * 1000) return cur;
    return { ...cur, lastSeenAt: new Date().toISOString() };
  }).catch(() => undefined);
}
