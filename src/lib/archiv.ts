/**
 * Archiv je Konto (Stefan, 26.12.2026, 23:50): unter der eigenen Kontonummer liegen Stundenzettel und Unterlagen jederzeit als PDF, immer
 * auf dem neuesten Stand, weil sie beim Abruf frisch gebaut werden. Geöffnet wird mit einem Abrufcode oder dem QR auf der Profilkarte.
 *
 * Der Code öffnet Lohn- und Arbeitszeiten, also: aus, bis die Person ihn selbst einschaltet; 80 Bit lang; nie gespeichert, sondern aus
 * dem Server-Schlüssel und einer laufenden Nummer gerechnet; „Neuer Code" macht den alten sofort ungültig. Nur das eigene Konto,
 * nie Daten des Teams. Fehlversuche bremst die Route.
 *
 * Zweiter Weg (M1, 30.12.2026): Kontonummer plus ein Code an die hinterlegte E-Mail (6 Ziffern, 5 Minuten, 5 Eingaben, einmal).
 * Er beweist das Postfach, braucht darum kein Einschalten und zeigt auch die Nachweise (lib/nachweise). Danach gilt ein
 * signierter Schein (15 Minuten), den nur die offene Seite kennt. Unbekannte Nummern sehen von außen genauso aus:
 * gleiche Antwort, gleicher Ablauf (auch für sie wird ein Datensatz angelegt, dessen Code niemand kennt).
 *
 * Kommt jemand nicht mehr an die E-Mail, stellt der Betreiber einen einmaligen Support-Code aus (`supportArchivCode`).
 * Er bekommt dabei keine Inhalte zu sehen, aber: wer Nummer und Code hat, kann öffnen. Darum Protokoll und Mail an die Person.
 */
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto";
import { deriveKey, findUser } from "./auth";
import { istBetreiber, protokoll } from "./betreiber";
import { mailLayout, sendMail } from "./mail";
import { dropNachweise } from "./nachweise";
import { otpDevEcho } from "./otp";
import { deleteJson, getJson, putJson, updateJson } from "./store";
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
  await dropNachweise(email);
  const a = await getJson<Archiv>(mine(email));
  if (!a) return;
  await deleteJson(codePath(a.number));
  await deleteJson(supportPath(a.number));
  await deleteJson(index(a.number));
  await deleteJson(mine(email));
}

/** Nummer und Code richtig, eingeschaltet, Konto noch da und nicht gesperrt: dann die Person, sonst nichts und ohne Grund. */
export async function openArchiv(numberIn: unknown, codeIn: unknown): Promise<{ archiv: Archiv; user: StoredUser } | null> {
  const number = cleanNumber(numberIn), code = cleanCode(codeIn);
  if (number.length !== 9 || code.length !== 16) return null;
  // Immer beide Lese-Schritte und der Vergleich: an der Dauer soll man eine vergebene Nummer nicht erkennen.
  const at = await getJson<{ email: string }>(index(number));
  const archiv = await getJson<Archiv>(mine(at?.email || "niemand@invalid"));
  const right = timingSafeEqual(Buffer.from(codeOf(archiv || { email: "niemand@invalid", number, rev: 0, on: false, createdAt: "" })), Buffer.from(code));
  if (!right || !archiv?.on || archiv.number !== number) return null;
  const user = await findUser(archiv.email);
  return user && !user.blockedAt ? { archiv, user } : null;
}

/* ── Code per E-Mail ──────────────────────────────────────────────────── */

export const MAIL_CODE_MS = 5 * 60_000;
export const SUPPORT_CODE_MS = 30 * 60_000;
export const TICKET_MS = 15 * 60_000;
export const CODE_TRIES = 5;

type EinmalCode = { salt: string; hash: string; expiresAt: string; tries: number; used?: boolean; email?: string; by?: string };
const codePath = (number: string) => `tmax/archiv-mc/${number}.json`;
const supportPath = (number: string) => `tmax/archiv-sc/${number}.json`;
const hashOf = (number: string, salt: string, code: string) => createHmac("sha256", deriveKey("archiv-mailcode", number)).update(`${salt}:${code}`).digest("hex");
const newRecord = (number: string, code: string, ms: number, more: Partial<EinmalCode>): EinmalCode => {
  const salt = randomBytes(12).toString("base64url");
  return { salt, hash: hashOf(number, salt, code), expiresAt: new Date(Date.now() + ms).toISOString(), tries: 0, ...more };
};

async function holderOf(number: string): Promise<{ archiv: Archiv; user: StoredUser } | null> {
  const at = await getJson<{ email: string }>(index(number));
  const archiv = at ? await getJson<Archiv>(mine(at.email)) : null;
  if (!archiv || archiv.number !== number) return null;
  const user = await findUser(archiv.email);
  return user && !user.blockedAt ? { archiv, user } : null;
}

export type CodeSender = (to: string, code: string) => Promise<unknown>;
const mailCode: CodeSender = async (to, code) => {
  if (otpDevEcho()) console.log(`[archiv] Prüfstand-Code für ${to}: ${code}`);
  return sendMail({
    to,
    subject: "Dein Code für das Archiv",
    scrubAfterSend: true,
    html: mailLayout({ headline: `Dein Code: ${code}`, lead: "Gib ihn auf der Archiv-Seite ein. Er gilt 5 Minuten und nur einmal.", more: ["Du hast nichts angefordert? Dann musst du nichts tun. Ohne diesen Code sieht niemand etwas."] }),
  });
};

/**
 * Code anfordern. Gibt bewusst nichts zurück: ob es die Nummer gibt, erfährt der Aufrufer nie.
 * Die Route ruft das erst NACH ihrer Antwort auf (sonst verriete die Dauer des Mail-Versands die Nummer).
 */
export async function sendeArchivCode(numberIn: unknown, send: CodeSender = mailCode): Promise<void> {
  const number = cleanNumber(numberIn);
  if (number.length !== 9) return;
  const hit = await holderOf(number);
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await putJson(codePath(number), newRecord(number, code, MAIL_CODE_MS, hit ? { email: hit.archiv.email } : {}));
  if (hit) await send(hit.archiv.email, code);
}

/** Eingabe zählen und vergleichen, in einem Schritt. Richtig = verbraucht. */
async function einloesen(path: string, number: string, code: string): Promise<EinmalCode | null> {
  let hit: EinmalCode | null = null;
  await updateJson<EinmalCode>(path, (cur) => {
    hit = null;
    if (!cur || cur.used || cur.tries >= CODE_TRIES || Date.parse(cur.expiresAt) <= Date.now()) return undefined;
    const right = timingSafeEqual(Buffer.from(hashOf(number, cur.salt, code)), Buffer.from(cur.hash));
    if (right) hit = cur;
    return { ...cur, tries: cur.tries + 1, ...(right ? { used: true } : {}) };
  });
  return hit;
}

/**
 * 6 Ziffern = Code aus der Mail, 12 Zeichen = Support-Code. Bei Erfolg ein Schein für die offene Seite, sonst null ohne Grund.
 * `req` nur für das Betreiber-Protokoll beim Einlösen eines Support-Codes.
 */
export async function pruefeArchivCode(numberIn: unknown, codeIn: unknown, req?: Request): Promise<{ ticket: string; support: boolean; email: string } | null> {
  const number = cleanNumber(numberIn), code = cleanCode(codeIn);
  const support = code.length === 12;
  if (number.length !== 9 || (!support && !/^\d{6}$/.test(code))) return null;
  const rec = await einloesen(support ? supportPath(number) : codePath(number), number, code);
  if (!rec?.email) return null;
  const at = await holderOf(number);
  if (!at || at.archiv.email !== rec.email) return null;
  if (support && req && rec.by) await protokoll(req, rec.by, "archivein", at.archiv.email);
  return { ticket: ticketFor(at.archiv), support, email: at.archiv.email };
}

/* ── Schein nach dem Code ─────────────────────────────────────────────── */

type Schein = { n: string; e: string; r: number; x: number };
const signTicket = (body: string) => createHmac("sha256", deriveKey("archiv-schein", "v1")).update(body).digest("base64url");

export function ticketFor(a: Archiv, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ n: a.number, e: a.email, r: a.rev, x: now + TICKET_MS } satisfies Schein)).toString("base64url");
  return `${body}.${signTicket(body)}`;
}

/** Gilt 15 Minuten; „Neuer Code" und Ausschalten in der App beenden ihn sofort (rev). */
export async function openTicket(ticket: unknown, now = Date.now()): Promise<{ archiv: Archiv; user: StoredUser } | null> {
  const [body, sig] = String(ticket || "").split(".");
  if (!body || !sig) return null;
  const a = Buffer.from(signTicket(body)), b = Buffer.from(sig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  let s: Schein;
  try { s = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Schein; } catch { return null; }
  if (!(s.x > now)) return null;
  const at = await holderOf(s.n);
  return at && at.archiv.email === s.e && at.archiv.rev === s.r ? at : null;
}

/* ── Support-Code (nur Betreiber) ─────────────────────────────────────── */

/**
 * Einmaliger Zugang, wenn jemand nicht mehr an die E-Mail kommt: 12 Zeichen, 30 Minuten, einmal, 5 Eingaben.
 * Nur als Funktion, es gibt (noch) keine Route. Wer eine baut, MUSS vorher `betreiberStand()` auf „drin" prüfen und
 * `frisch()` verlangen (lib/betreiber). Vorher am Telefon prüfen, wer wirklich fragt: der Code öffnet Löhne und Verträge.
 * Zurück gehen nur Nummer, Code und Ablauf, nie Inhalte.
 */
export async function supportArchivCode(req: Request, byEmail: string, targetEmail: string, warn?: CodeSender): Promise<{ number: string; code: string; expiresAt: string } | null> {
  if (!istBetreiber(byEmail)) return null;
  const user = await findUser(targetEmail);
  if (!user || user.blockedAt) return null;
  const a = await archivFor(user.email);
  let code = "";
  for (let i = 0; i < 12; i++) code += SIGNS[randomInt(0, SIGNS.length)];
  const rec = newRecord(a.number, code, SUPPORT_CODE_MS, { email: a.email, by: byEmail.toLowerCase() });
  // Erst ins Protokoll, dann gültig: ohne Eintrag kein Code.
  await protokoll(req, byEmail.toLowerCase(), "archivcode", a.email);
  await putJson(supportPath(a.number), rec);
  const tell: CodeSender = warn || ((to) => sendMail({ to, subject: "Zugangscode für dein Archiv", html: mailLayout({ headline: "Der Support hat einen Zugangscode ausgestellt", lead: "Er öffnet einmal dein Archiv und gilt 30 Minuten.", more: ["Du hast nicht darum gebeten? Dann antworte bitte sofort auf diese Mail."] }) }));
  await tell(a.email, "").catch(() => undefined);
  return { number: showNumber(a.number), code: showCode(code), expiresAt: rec.expiresAt };
}
