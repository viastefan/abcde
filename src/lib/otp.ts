import { createHash, createHmac, randomInt, randomUUID, timingSafeEqual } from "crypto";
import { getJson, putJson, deleteJson } from "./store";
import { sendLoginCodeMail } from "./mail";
import { mailState, type MailState } from "./mailqueue";

/**
 * Passwortloser Zugang (Stefan, 11.12.2026): Anmeldung nur per
 * E-Mail + Einmal-Code. Sicherheits-Regeln (Ende-zu-Ende):
 * - Code: 6 Ziffern, 5 Minuten gültig, nur EINMAL verwendbar.
 * - Gespeichert wird nur der Hash (SHA-256 über Code + Datensatz-Salz) —
 *   nie der Code selbst.
 * - Max. 5 Versuche je Code; danach ist der Code tot (neuer nötig).
 * - Versand-Limits: max. 5 Codes je Stunde und E-Mail (im Datensatz
 *   gezählt) + IP-Limit in der Route (lib/ratelimit).
 * - Nach 5 Fehlversuchen auf einen Code: 30 Min. Sperre für neue Codes.
 * Dev-Echo NUR für lokale Tests: Wenn SCHIFTA_OTP_DEV_ECHO=1 gesetzt
 * ist UND das Datei-Backend läuft, gibt die Request-Route den Code
 * zusätzlich in der Antwort zurück (E2E). Im Blob-Betrieb (live)
 * ist das hart deaktiviert.
 */
export type OtpRecord = {
  email: string;
  salt: string;
  hash: string;
  expiresAt: string;
  attempts: number;
  sentLog: string[]; // ISO-Zeitpunkte der Versände (letzte Stunde zählt)
  lockedUntil?: string;
  createdAt: string;
  /** Kennung der Mail mit dem neuesten Code: die Code-Seite fragt damit, ob sie zurückkam (`codeMailState`). */
  mailId?: string;
  /** Code war richtig, es fehlt nur noch der Name. */
  held?: boolean;
  // Vorgänger-Code (falls kurz hintereinander zwei Codes angefordert
  // wurden): Mails können in falscher Reihenfolge ankommen — wer den
  // ersten (noch gültigen) Code eintippt, darf nicht scheitern. Der
  // Vorgänger gilt mit seiner eigenen Ablaufzeit, danach ist er tot.
  prev?: { salt: string; hash: string; expiresAt: string };
};

const path = (email: string) => `tmax/otp/${encodeURIComponent(email.toLowerCase())}.json`;
export const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_SENDS_PER_HOUR = 5;
const LOCK_MS = 30 * 60 * 1000;

/**
 * Code-Hash mit Server-Geheimnis (Sicherheits-Prüfung, 13.12.2026): Der
 * frühere reine SHA-256 über Salz + 6 Ziffern liess sich nach Einsicht in
 * den Datensatz offline in Sekunden durchprobieren. HMAC mit AUTH_SECRET
 * macht den gespeicherten Hash ohne das Geheimnis wertlos. Präfix „h1:"
 * kennzeichnet das Verfahren; ältere Datensätze (≤ 10 Min. gültig) werden
 * beim Prüfen noch erkannt.
 */
const OTP_SECRET = process.env.AUTH_SECRET || "schifta-dev-otp-secret";
function hashCode(code: string, salt: string): string {
  return `h1:${createHmac("sha256", OTP_SECRET).update(`${salt}:${code}`).digest("hex")}`;
}
function codeMatches(code: string, salt: string, stored: string): boolean {
  const given = stored.startsWith("h1:")
    ? hashCode(code, salt)
    : createHash("sha256").update(`${salt}:${code}`).digest("hex");
  const a = Buffer.from(given);
  const b = Buffer.from(stored);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function otpDevEcho(): boolean {
  return (
    process.env.SCHIFTA_OTP_DEV_ECHO === "1" &&
    (process.env.SCHIFTA_DATA_BACKEND || "").toLowerCase() === "file"
  );
}

export type RequestResult =
  | { ok: true; ticket: string; devCode?: string }
  | { ok: false; reason: "locked" | "rate" };

/**
 * Wirksames Sperr-Ende: Die Sperre wurde als Burn-Zeitpunkt + 30 Min.
 * gespeichert; wirksam sind höchstens 10 Minuten ab dem Burn
 * (lockedUntil − 20 Min.). NOTFALL-FIX 11.12.2026: Durch den CDN-Lese-
 * fehler (siehe store.ts) verbrannten ehrliche Nutzer ihre Versuche
 * und sperrten sich selbst aus — die lange Sperre darf sie jetzt
 * nicht länger aussperren; für neue Sperren gilt LOCK_MS weiter,
 * wirksam gedeckelt auf 10 Minuten.
 */
function effectiveLockEnd(record: OtpRecord): number {
  if (!record.lockedUntil) return 0;
  const end = new Date(record.lockedUntil).getTime();
  // lockedUntil = Burn + 30 Min. → wirksam bis Burn + 10 Min. = Ende − 20 Min.
  return end - 20 * 60 * 1000;
}

export async function requestLoginCode(email: string): Promise<RequestResult> {
  const clean = email.trim().toLowerCase();
  const now = Date.now();
  const existing = await getJson<OtpRecord>(path(clean));
  if (existing && effectiveLockEnd(existing) > now) {
    return { ok: false, reason: "locked" };
  }
  const sentLog = (existing?.sentLog || []).filter(
    (t) => now - new Date(t).getTime() < 60 * 60 * 1000,
  );
  if (sentLog.length >= MAX_SENDS_PER_HOUR) return { ok: false, reason: "rate" };

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const salt = randomUUID();
  const mailId = randomUUID();
  const record: OtpRecord = {
    email: clean,
    salt,
    hash: hashCode(code, salt),
    expiresAt: new Date(now + OTP_TTL_MS).toISOString(),
    attempts: 0,
    sentLog: [...sentLog, new Date(now).toISOString()],
    createdAt: new Date(now).toISOString(),
    mailId,
    ...(existing && new Date(existing.expiresAt).getTime() > now
      ? { prev: { salt: existing.salt, hash: existing.hash, expiresAt: existing.expiresAt } }
      : {}),
  };
  await putJson(path(clean), record);
  await sendLoginCodeMail(clean, code, mailId);
  return { ok: true, ticket: mailId, ...(otpDevEcho() ? { devCode: code } : {}) };
}

/** Kam die Mail mit dem neuesten Code an? Nur für den, der den Code angefordert hat (`ticket` aus der Antwort darauf). */
export async function codeMailState(email: string, ticket: string): Promise<MailState> {
  const record = await getJson<OtpRecord>(path(email.trim().toLowerCase())).catch(() => null);
  return record?.mailId && record.mailId === ticket ? mailState(record.mailId) : "unbekannt";
}

export type VerifyResult =
  | { ok: true }
  | { ok: false; reason: "none" | "expired" | "wrong" | "locked"; attemptsLeft?: number };

export async function verifyLoginCode(email: string, code: string, opts: { keep?: boolean } = {}): Promise<VerifyResult> {
  const clean = email.trim().toLowerCase();
  let record = await getJson<OtpRecord>(path(clean));
  // Frisch angeforderter Code: Der Speicher (Blob) zeigt einen eben geschriebenen Datensatz auf einem
  // anderen Server-Knoten manchmal erst nach einem Moment. Statt gleich „kein gültiger Code" zu melden,
  // kurz nachsehen (Stefan, 16.12.2026: der erste Versuch scheiterte immer, obwohl unter 5 Minuten).
  for (let i = 0; !record && i < 3; i++) {
    await new Promise((r) => setTimeout(r, 450));
    record = await getJson<OtpRecord>(path(clean));
  }
  if (!record) return { ok: false, reason: "none" };
  const now = Date.now();
  // Aktive Sperre: NICHT anfassen — früher verlängerte jeder weitere
  // Versuch die Sperre um volle 30 Minuten (Selbst-Aussperr-Falle).
  if (effectiveLockEnd(record) > now) return { ok: false, reason: "locked" };
  if (new Date(record.expiresAt).getTime() < now) {
    await deleteJson(path(clean));
    return { ok: false, reason: "expired" };
  }
  const typed = String(code).trim();
  const curOk = codeMatches(typed, record.salt, record.hash);
  const prevOk = Boolean(
    record.prev &&
      new Date(record.prev.expiresAt).getTime() > now &&
      codeMatches(typed, record.prev.salt, record.prev.hash),
  );
  if (!curOk && !prevOk) {
    const attempts = record.attempts + 1;
    if (attempts >= MAX_ATTEMPTS) {
      // Code ist tot + Sperre gegen weiteres Raten/Versenden.
      await putJson(path(clean), {
        ...record,
        attempts,
        hash: "verbraucht",
        lockedUntil: new Date(now + LOCK_MS).toISOString(),
      });
      return { ok: false, reason: "locked" };
    }
    await putJson(path(clean), { ...record, attempts });
    return { ok: false, reason: "wrong", attemptsLeft: MAX_ATTEMPTS - attempts };
  }
  // Neues Konto, der Name fehlt noch: Code stimmt, bleibt aber für den nächsten
  // Schritt gültig. Früher war er hier schon verbraucht, und die Registrierung
  // scheiterte nach dem Namen immer (Stefan, 16.12.2026). Einmal frische 5 Minuten.
  if (opts.keep) {
    const until = new Date(now + OTP_TTL_MS).toISOString();
    if (!record.held) await putJson(path(clean), { ...record, held: true, expiresAt: until, ...(record.prev ? { prev: { ...record.prev, expiresAt: until } } : {}) });
    return { ok: true };
  }
  // Einmalig: Datensatz sofort löschen — derselbe Code geht nie wieder.
  await deleteJson(path(clean));
  return { ok: true };
}
