import { avatarUrlOf, makeFromName } from "./avatar/byname";
import { fillActive, mergeView, rememberHome } from "./employers";
import { createHmac, randomBytes, scrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";
import type { SessionUser, StoredUser } from "./types";
import { getJson, putJson, updateJson } from "./store";

const scryptAsync = promisify(scrypt);

export const SESSION_COOKIE = "tmax_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 Tage

const DEV_SECRET = "tmax-dev-secret-bitte-in-vercel-ersetzen";
const SECRET = process.env.AUTH_SECRET || DEV_SECRET;

/**
 * Ehrlicher Zustand des Session-Schlüssels (Bündel 7): „strong" heißt —
 * eigenes AUTH_SECRET gesetzt, mindestens 32 Zeichen, nicht der
 * Entwicklungs-Standard. Der Admin-Systemstatus zeigt das an; im
 * Produktivbetrieb wird einmal laut gewarnt, statt still mit dem
 * öffentlichen Standard zu signieren.
 */
export function authSecretStatus(): { set: boolean; strong: boolean } {
  const value = process.env.AUTH_SECRET || "";
  return { set: Boolean(value), strong: value.length >= 32 && value !== DEV_SECRET };
}

if (process.env.NODE_ENV === "production" && !authSecretStatus().strong) {
  console.error(
    "[auth] WARNUNG: AUTH_SECRET fehlt oder ist zu schwach — Sessions werden mit dem Entwicklungs-Standard signiert. In Vercel ein eigenes AUTH_SECRET (mind. 32 Zeichen) setzen.",
  );
}

/* ---------- Passwort-Hashing (scrypt, Salz pro Nutzer) ---------- */

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${salt}:${derived.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  const expected = Buffer.from(hash, "hex");
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

/* ---------- Session-Token (HMAC-signiert, wie bei Myulo) ---------- */

function sign(payload: string): string {
  return createHmac("sha256", SECRET).update(payload).digest("base64url");
}

/** Schlüssel, der nie gespeichert wird: aus Zweck und Inhalt gerechnet (Archiv-Code, `lib/archiv.ts`). */
export const deriveKey = (purpose: string, value: string): Buffer => createHmac("sha256", SECRET).update(`${purpose}\n${value}`).digest();

export function createSessionToken(user: SessionUser): string {
  const now = Math.floor(Date.now() / 1000);
  const body = Buffer.from(
    JSON.stringify({ ...user, iat: now, exp: now + SESSION_TTL_SECONDS }),
  ).toString("base64url");
  return `${body}.${sign(body)}`;
}

export function readSessionToken(token: string | undefined): SessionUser | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  // Signatur zeitkonstant vergleichen (kein Timing-Leck).
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
    return { id: data.id, email: data.email, name: data.name, role: data.role || "solo", epoch: data.epoch || 0, demo: data.demo || undefined, sid: data.sid || undefined };
  } catch {
    return null;
  }
}

/* ---------- Nutzer-Speicher (ein Blob pro Nutzer) ---------- */

const userPath = (email: string) => `tmax/users/${encodeURIComponent(email.toLowerCase())}.json`;

export async function findUser(email: string): Promise<StoredUser | null> {
  const user = await getJson<StoredUser>(userPath(email)) || freshDemo(email);
  rememberHome(user);
  return user;
}

/**
 * Beispiel-Konten, die diese Anfrage eben noch gelesen hat (28.12.2026). Direkt nach dem Anlegen eines Demo-Raums liefert die
 * Ablage ein Konto mal und mal nicht: die Sitzung fand es, der nächste Zugriff nicht mehr, und die Demo endete mit „Dein Konto
 * wurde nicht gefunden" (Android-Prüfstand). Gilt nur für Demo-Sitzungen und nur drei Sekunden.
 */
const demoSeen = new Map<string, { user: StoredUser; at: number }>();
export const rememberDemo = (user: StoredUser) => void demoSeen.set(user.email.toLowerCase(), { user, at: Date.now() });
export const forgetDemo = () => demoSeen.clear();
function freshDemo(email: string): StoredUser | null {
  const s = demoSeen.get(email.trim().toLowerCase());
  return s && Date.now() - s.at < 3000 ? structuredClone(s.user) : null;
}

export async function saveUser(user: StoredUser): Promise<void> {
  // Niemand startet als Buchstaben: einmal je Konto ein Avatar aus dem Namen (Stefan, 30.12.2026). Ohne Ablage, das Bild rechnet /api/avatar.
  if (!user.avatarUrl && !user.avatarAuto && user.name?.trim()) {
    const make = makeFromName(user.name);
    user.avatarMake = make; user.avatarUrl = avatarUrlOf(make); user.avatarDrawn = true; user.avatarAuto = true;
  }
  // Aus Sicht einer anderen Firma gelesen (lib/employers): in die richtige
  // Mitgliedschaft schreiben, der gewählte Arbeitsplatz bleibt, wie er ist.
  if (user.asCompany) {
    const stored = await findUser(user.email);
    if (stored) {
      await putJson(userPath(user.email), mergeView(stored, user));
      return;
    }
  }
  const { asCompany: _view, ...clean } = user;
  void _view;
  const next = fillActive(clean);
  rememberHome(next);
  await putJson(userPath(user.email), next);
}

/** Ein einzelnes Feld am Konto ändern, ohne gleichzeitige Schreiber zu überholen. */
export async function patchUser(email: string, fn: (u: StoredUser) => StoredUser): Promise<void> {
  await updateJson<StoredUser>(userPath(email), (u) => (u ? fn(u) : undefined));
}

export function sessionCookieHeader(token: string): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${
    process.env.NODE_ENV === "production" ? "; Secure" : ""
  }`;
}

export function clearCookieHeader(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
