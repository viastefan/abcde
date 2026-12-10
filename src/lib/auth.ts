import { createHmac, randomBytes, scrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";
import type { SessionUser, StoredUser } from "./types";
import { getJson, putJson } from "./store";

const scryptAsync = promisify(scrypt);

export const SESSION_COOKIE = "tmax_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 Tage

const SECRET = process.env.AUTH_SECRET || "tmax-dev-secret-bitte-in-vercel-ersetzen";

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
    return { id: data.id, email: data.email, name: data.name, role: data.role || "solo" };
  } catch {
    return null;
  }
}

/* ---------- Nutzer-Speicher (ein Blob pro Nutzer) ---------- */

const userPath = (email: string) => `tmax/users/${encodeURIComponent(email.toLowerCase())}.json`;

export async function findUser(email: string): Promise<StoredUser | null> {
  return getJson<StoredUser>(userPath(email));
}

export async function saveUser(user: StoredUser): Promise<void> {
  await putJson(userPath(user.email), user);
}

export function sessionCookieHeader(token: string): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${
    process.env.NODE_ENV === "production" ? "; Secure" : ""
  }`;
}

export function clearCookieHeader(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
