/**
 * Mitarbeiter-Zugang (Bündel 3, Pland-Muster — bei uns per Mail):
 * Der Admin legt den Mitarbeiter mit Name + E-Mail an; das System
 * erstellt das Konto sofort (Status „ausstehend") mit kurzer
 * Identifikationsnummer und vorläufigem Passwort (nur als Hash
 * gespeichert). Der Mitarbeiter loggt sich mit ID + vorläufigem
 * Passwort ein und MUSS dann ein eigenes Passwort vergeben — das
 * vorläufige ist ein Einmal-Zugang mit Ablauf (7 Tage) und wird
 * danach ungültig. Der Admin kann den Zugang jederzeit neu senden
 * (neues vorläufiges Passwort, das alte ist sofort tot).
 */
import { randomBytes } from "crypto";
import { hashPassword, saveUser } from "./auth";
import { listJson } from "./store";
import type { StoredUser } from "./types";

const userPrefix = "tmax/users/";

/** Gültigkeit des vorläufigen Passworts in Tagen. */
export const TEMP_ACCESS_TTL_DAYS = 7;

/** ID normalisieren: Leerzeichen/Bindestriche raus, Großschreibung. */
export function normalizeLoginId(value: string): string {
  return value.replace(/[\s-]/g, "").toUpperCase();
}

/** 6-stellige Identifikationsnummer, eindeutig unter allen Konten. */
async function generateLoginId(): Promise<string> {
  const users = await listJson<StoredUser>(userPrefix);
  const taken = new Set(users.map((u) => (u.loginId ? normalizeLoginId(u.loginId) : "")));
  for (let i = 0; i < 50; i++) {
    const id = String(100000 + (randomBytes(4).readUInt32BE(0) % 900000));
    if (!taken.has(id)) return id;
  }
  // Praktisch unerreichbar — notfalls Zeitstempel-basiert.
  return String(100000 + (Date.now() % 900000));
}

/** Vorläufiges Passwort: 8 Zeichen ohne Verwechslungs-Zeichen, in zwei Gruppen. */
function generateTempPassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(8);
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4)}`;
}

/** Nutzer über seine Identifikationsnummer finden (oder null). */
export async function findUserByLoginId(loginId: string): Promise<StoredUser | null> {
  const wanted = normalizeLoginId(loginId);
  if (!wanted) return null;
  const users = await listJson<StoredUser>(userPrefix);
  return users.find((u) => u.loginId && normalizeLoginId(u.loginId) === wanted) || null;
}

export type IssuedAccess = { loginId: string; tempPassword: string; expiresAt: string };

/**
 * Neuen vorläufigen Zugang ausstellen: ID (falls noch keine da ist),
 * frisches vorläufiges Passwort (Hash), Ablauf in 7 Tagen, Zwang zur
 * eigenen Passwort-Vergabe. Gibt die Klartext-Daten EINMAL zurück
 * (für Mail + Admin-Anzeige) — gespeichert wird nur der Hash.
 */
export async function issueTempAccess(user: StoredUser): Promise<IssuedAccess> {
  const loginId = user.loginId || (await generateLoginId());
  const tempPassword = generateTempPassword();
  const expiresAt = new Date(Date.now() + TEMP_ACCESS_TTL_DAYS * 86_400_000).toISOString();
  user.loginId = loginId;
  user.tempPasswordHash = await hashPassword(tempPassword);
  user.tempPasswordExpiresAt = expiresAt;
  user.mustSetPassword = true;
  await saveUser(user);
  return { loginId, tempPassword, expiresAt };
}

/** Ist der vorläufige Zugang dieses Kontos abgelaufen? */
export function tempAccessExpired(user: StoredUser): boolean {
  if (!user.tempPasswordExpiresAt) return true;
  return new Date(user.tempPasswordExpiresAt).getTime() < Date.now();
}
