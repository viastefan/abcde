import { createHash, randomBytes } from "crypto";
import { deleteJson, getJson, putJson } from "./store";

/**
 * Einmal-Anmelde-Links (Magic Links) — Notfall-/Support-Zugang
 * (Stefan, 11.12.2026, 16:51 Uhr): Wenn der Code-Weg klemmt, kann ein
 * einzelner, kurzlebiger Link eine Geräte-Sitzung öffnen.
 * Sicherheit: Token nur als SHA-256-Hash gespeichert, 60 Minuten
 * gültig, genau EINMAL verwendbar, danach gelöscht. Erzeugt wird ein
 * Link ausschließlich über die CRON_SECRET-geschützte Admin-Route.
 */
export type MagicRecord = {
  email: string;
  createdAt: string;
  expiresAt: string;
};

const MAGIC_TTL_MS = 60 * 60 * 1000;
const magicPath = (hash: string) => `tmax/magic/${hash}.json`;
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createMagicLink(email: string): Promise<{ token: string; expiresAt: string }> {
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  const record: MagicRecord = {
    email: email.trim().toLowerCase(),
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + MAGIC_TTL_MS).toISOString(),
  };
  await putJson(magicPath(hashToken(token)), record);
  return { token, expiresAt: record.expiresAt };
}

/** Token einlösen: gibt die E-Mail zurück und löscht den Datensatz
 *  in jedem Fall (Einmal-Nutzung + kein Replay über CDN-Reste). */
export async function consumeMagicLink(token: string): Promise<string | null> {
  if (!token || token.length < 20 || token.length > 128) return null;
  const path = magicPath(hashToken(token));
  const record = await getJson<MagicRecord>(path);
  if (!record) return null;
  await deleteJson(path).catch(() => undefined);
  if (Date.parse(record.expiresAt) < Date.now()) return null;
  return record.email;
}
