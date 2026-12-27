/**
 * Archiv je Konto (Stefan, 26.12.2026, 23:50): unter der eigenen Kontonummer liegen Stundenzettel und Unterlagen jederzeit als PDF, immer
 * auf dem neuesten Stand, weil sie beim Abruf frisch gebaut werden. Geöffnet wird mit einem Abrufcode oder dem QR auf der Profilkarte.
 *
 * Der Code öffnet Lohn- und Arbeitszeiten, also: aus, bis die Person ihn selbst einschaltet; 80 Bit lang; nie gespeichert, sondern aus
 * dem Server-Schlüssel und einer laufenden Nummer gerechnet; „Neuer Code" macht den alten sofort ungültig. Nur das eigene Konto,
 * nie Daten des Teams. Fehlversuche bremst die Route.
 */
import { randomInt, timingSafeEqual } from "crypto";
import { deriveKey, findUser } from "./auth";
import { deleteJson, getJson, putJson } from "./store";
import type { StoredUser } from "./types";

export type Archiv = { email: string; number: string; rev: number; on: boolean; createdAt: string; lastAt?: string; opens?: number };

const mine = (email: string) => `tmax/archiv/${encodeURIComponent(email.toLowerCase())}.json`;
const index = (number: string) => `tmax/archiv-nr/${number}.json`;
/** Ohne 0, 1, I, L, O, U: am Telefon und auf Papier nicht zu verwechseln. */
const SIGNS = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

export const cleanNumber = (v: unknown) => String(v ?? "").replace(/\D/g, "").slice(0, 9);
export const cleanCode = (v: unknown) => String(v ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "").slice(0, 16);
export const showNumber = (n: string) => n.replace(/(\d{3})(?=\d)/g, "$1 ");
export const showCode = (c: string) => c.replace(/(.{4})(?=.)/g, "$1-");

export function codeOf(a: Archiv): string {
  const raw = deriveKey("archiv", `${a.email}|${a.number}|${a.rev}`);
  let out = "";
  for (let i = 0; i < 16; i++) out += SIGNS[(raw[i] * 256 + raw[i + 16]) % SIGNS.length];
  return out;
}

/** Die Kontonummer gibt es von Anfang an, den Zugang erst nach dem Einschalten. */
export async function archivFor(email: string): Promise<Archiv> {
  const key = email.toLowerCase();
  const old = await getJson<Archiv>(mine(key));
  if (old) return old;
  let number = "";
  for (let i = 0; i < 8; i++) {
    number = String(randomInt(100_000_000, 1_000_000_000));
    if (!(await getJson(index(number)))) break;
  }
  const made: Archiv = { email: key, number, rev: 1, on: false, createdAt: new Date().toISOString() };
  await putJson(index(number), { email: key });
  await putJson(mine(key), made);
  return made;
}

export async function saveArchiv(a: Archiv): Promise<void> {
  await putJson(mine(a.email), a);
}

/** Beim Löschen des Kontos verschwindet auch der Zugang. */
export async function dropArchiv(email: string): Promise<void> {
  const a = await getJson<Archiv>(mine(email));
  if (!a) return;
  await deleteJson(index(a.number));
  await deleteJson(mine(email));
}

/** Nummer und Code richtig, eingeschaltet, Konto noch da: dann die Person, sonst nichts und ohne Grund. */
export async function openArchiv(numberIn: unknown, codeIn: unknown): Promise<{ archiv: Archiv; user: StoredUser } | null> {
  const number = cleanNumber(numberIn), code = cleanCode(codeIn);
  if (number.length !== 9 || code.length !== 16) return null;
  const at = await getJson<{ email: string }>(index(number));
  const archiv = at ? await getJson<Archiv>(mine(at.email)) : null;
  if (!archiv?.on || archiv.number !== number) return null;
  if (!timingSafeEqual(Buffer.from(codeOf(archiv)), Buffer.from(code))) return null;
  const user = await findUser(archiv.email);
  return user ? { archiv, user } : null;
}
