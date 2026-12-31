/**
 * Betreiber-Bereich (Stefan, 28.12.2026, 14:26: „wo kann ich alle Neuanmeldungen einsehen … ultra ultra sicher"): /betreiber.
 *
 * Wer hinein darf: nur das Konto auf KONTAKT_MAIL und die Adressen in BETREIBER_EMAILS. Das übrige Team (lib/team) nicht.
 * Wie: angemeldet sein UND Code aus der Authenticator-App. Danach gilt eine eigene kurze Sitzung (30 Minuten ohne Tun, höchstens
 * 4 Stunden), immer nur eine zur selben Zeit. Heikles (Export, Sperren) verlangt den Code noch einmal, wenn er älter als 5 Minuten ist.
 *
 * Was er NIE zeigt, weil es hier niemand braucht: Passwörter (gibt es nur als nicht umkehrbare Prüfsumme), Codes, Schlüssel, IBAN,
 * Lohn, Krankheit, Standorte, Chats, Fotos. Wer hier ein Feld ergänzt, trägt es in `accountRow` ein; ganze Datensätze gehen nie raus.
 *
 * Jeder Zugriff steht im Protokoll (`tmax/betreiber/protokoll`), auch der Blick in ein einzelnes Konto.
 */
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { authSecretStatus, deriveKey, findUser } from "./auth";
import { KONTAKT_MAIL } from "./kontakt";
import { mailLayout, sendMail } from "./mail";
import { otpDevEcho, requestLoginCode, verifyLoginCode } from "./otp";
import { clientIp, rateLimitCheck, rateLimitHit } from "./ratelimit";
import { open, seal } from "./secretbox";
import { currentUser } from "./session";
import { deviceLabel } from "./sessions";
import { getJson, listJson, putJson, updateJson } from "./store";
import { checkTotp, newSecret, totpUri } from "./totp";
import type { StoredUser } from "./types";

const LIVE = process.env.NODE_ENV === "production";
/** Lokaler Prüfstand (Datei-Ablage) läuft ohne https: dort ohne __Host- und Secure. */
const LOCAL = (process.env.SCHIFTA_DATA_BACKEND || "").toLowerCase() === "file";
export const BETREIBER_COOKIE = LIVE && !LOCAL ? "__Host-stundello-betreiber" : "stundello-betreiber";
const IDLE = 30 * 60_000, MOST = 4 * 60 * 60_000, FRESH = 5 * 60_000, WINDOW = 15 * 60_000, TRIES = 5;

export const betreiberMails = (): string[] => [
  ...new Set([KONTAKT_MAIL, ...(process.env.BETREIBER_EMAILS || "").split(",")].map((m) => m.trim().toLowerCase()).filter(Boolean)),
];
export const istBetreiber = (email?: string | null) => Boolean(email) && betreiberMails().includes(email!.trim().toLowerCase());

/** Ohne starken AUTH_SECRET ließen sich Anmeldungen fälschen: dann bleibt der Bereich zu. */
export const zu = () => LIVE && !authSecretStatus().strong;

type Zugang = { email: string; secret?: string; pending?: string; since?: string; last?: number; codes?: string[]; sitzung?: string; ort?: string };
const zugangPfad = (email: string) => `tmax/betreiber/zugang/${createHash("sha256").update(email.toLowerCase()).digest("hex").slice(0, 32)}.json`;
const secretOf = (z: Zugang | null) => open<string>("betreiber", z?.secret);
const codeHash = (email: string, code: string) => createHmac("sha256", deriveKey("betreiber-ersatz", email)).update(code.replace(/[^A-Z0-9]/g, "")).digest("hex");

/* ── Protokoll ── */
export const PROTOKOLL_ART = {
  anmeldung: "Angemeldet", fehlversuch: "Falscher Code", gesperrt: "Zu viele Versuche", eingerichtet: "Zweiter Schutz eingerichtet", ersatzcode: "Mit Ersatz-Code angemeldet",
  abmeldung: "Abgemeldet", konto: "Konto angesehen", export: "Liste geladen", sperre: "Konto gesperrt", entsperrt: "Konto entsperrt", rauswurf: "Überall abgemeldet", mail: "Mail erneut gesendet",
  archivcode: "Archiv-Zugangscode ausgestellt", archivein: "Archiv-Zugangscode eingelöst",
} as const;
export type ProtokollArt = keyof typeof PROTOKOLL_ART;
export type ProtokollZeile = { id: string; at: string; art: ProtokollArt; von: string; was?: string; geraet: string; ip: string };
const ORT = "tmax/betreiber/protokoll/";
/** Von der Adresse bleibt nur der vordere Teil: reicht, um etwas Fremdes zu erkennen. */
const kurzIp = (ip: string) => (ip.includes(":") ? ip.split(":").slice(0, 3).join(":") + ":…" : ip.split(".").slice(0, 2).join(".") + ".…");
export async function protokoll(req: Request, von: string, art: ProtokollArt, was?: string): Promise<void> {
  const at = new Date().toISOString(), id = randomUUID();
  await putJson(`${ORT}${at.slice(0, 7)}/${at.replace(/[:.]/g, "-")}-${id.slice(0, 8)}.json`, {
    id, at, art, von, ...(was ? { was: was.slice(0, 200) } : {}), geraet: deviceLabel(req.headers.get("user-agent")), ip: kurzIp(clientIp(req)),
  } satisfies ProtokollZeile);
}
export async function protokollLesen(): Promise<ProtokollZeile[]> {
  const now = new Date(), before = new Date(now.getFullYear(), now.getMonth() - 1, 15);
  const months = [now, before].map((d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  return (await Promise.all(months.map((m) => listJson<ProtokollZeile>(`${ORT}${m}/`)))).flat().sort((a, b) => b.at.localeCompare(a.at)).slice(0, 300);
}
async function warnen(email: string, headline: string, lead: string): Promise<void> {
  await sendMail({ to: email, subject: headline, html: mailLayout({ headline, lead, more: ["Warst du das nicht? Dann melde dich in Stundello überall ab und schreib uns sofort."] }) }).catch(() => false);
}

/* ── Sitzung ── */
type Schein = { e: string; s: string; k: string; von: number; bis: number; frisch: number };
const sign = (body: string) => createHmac("sha256", deriveKey("betreiber-sitzung", "v1")).update(body).digest("base64url");
const packen = (x: Schein) => { const b = Buffer.from(JSON.stringify(x)).toString("base64url"); return `${b}.${sign(b)}`; };
function lesen(v?: string): Schein | null {
  const [b, s] = (v || "").split(".");
  if (!b || !s) return null;
  const a = Buffer.from(sign(b)), g = Buffer.from(s);
  if (a.length !== g.length || !timingSafeEqual(a, g)) return null;
  try { return JSON.parse(Buffer.from(b, "base64url").toString("utf8")) as Schein; } catch { return null; }
}
const kopf = (value: string, age: number) => `${BETREIBER_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${LIVE && !LOCAL ? "; Secure" : ""}`;

export type Stand =
  | { stand: "fremd" }
  | { stand: "zu" }
  | { stand: "neu"; me: StoredUser }
  | { stand: "code"; me: StoredUser }
  | { stand: "drin"; me: StoredUser; schein: Schein; cookie: string };

/** Wo steht diese Anfrage? „fremd" bekommt immer dieselbe Antwort wie eine Seite, die es nicht gibt. */
export async function betreiberStand(): Promise<Stand> {
  const session = await currentUser();
  if (!session || session.demo || !session.sid || !istBetreiber(session.email)) return { stand: "fremd" };
  if (zu()) return { stand: "zu" };
  const me = await findUser(session.email);
  if (!me) return { stand: "fremd" };
  const z = await getJson<Zugang>(zugangPfad(me.email));
  if (!secretOf(z)) return { stand: "neu", me };
  const x = lesen((await cookies()).get(BETREIBER_COOKIE)?.value), now = Date.now();
  // Gehört zu genau dieser Geräte-Sitzung und zur letzten Anmeldung im Bereich.
  if (!x || x.e !== me.email.toLowerCase() || x.k !== session.sid || x.s !== z?.sitzung || now > x.bis || now > x.von + MOST) return { stand: "code", me };
  const next = { ...x, bis: Math.min(now + IDLE, x.von + MOST) };
  return { stand: "drin", me, schein: next, cookie: kopf(packen(next), Math.round((next.bis - now) / 1000)) };
}

/** Nur von der eigenen Seite aus: fremde Seiten können nichts auslösen. */
export function eigeneSeite(req: Request): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = req.headers.get("origin"), host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  if (!origin) return site === "same-origin";
  try { return new URL(origin).host === host; } catch { return false; }
}

export class ZugangFehler extends Error { constructor(message: string, public status = 400) { super(message); } }

/** Zählt Fehlversuche je Konto und je Anschluss. Nach fünf ist eine Viertelstunde Pause. */
async function geprueft<T>(req: Request, email: string, fn: () => Promise<T | null>): Promise<T> {
  const keys = [`betreiber:${email.toLowerCase()}`, `betreiber-ip:${clientIp(req)}`];
  if (!(await Promise.all(keys.map((k) => rateLimitCheck(k, TRIES, WINDOW)))).every(Boolean)) throw new ZugangFehler("Zu viele Versuche. Warte 15 Minuten.", 429);
  const ok = await fn();
  if (ok) return ok;
  await Promise.all(keys.map((k) => rateLimitHit(k, WINDOW)));
  await protokoll(req, email, "fehlversuch");
  if (!(await rateLimitCheck(keys[0], TRIES, WINDOW))) {
    await protokoll(req, email, "gesperrt");
    await warnen(email, "Falsche Codes im Betreiber-Bereich", "Jemand hat fünfmal einen falschen Code eingegeben. Der Zugang ist für 15 Minuten zu.");
  }
  throw new ZugangFehler("Dieser Code stimmt nicht.", 401);
}

async function sidJetzt(): Promise<string> {
  const s = await currentUser();
  if (!s?.sid) throw new ZugangFehler("Bitte melde dich neu an.", 401);
  return s.sid;
}
async function neueSitzung(req: Request, email: string): Promise<string> {
  const now = Date.now(), s = randomUUID(), k = await sidJetzt(), ort = `${deviceLabel(req.headers.get("user-agent"))}, ${kurzIp(clientIp(req))}`;
  let before: string | undefined;
  await updateJson<Zugang>(zugangPfad(email), (z) => { if (!z) return undefined; before = z.ort; return { ...z, sitzung: s, ort }; });
  if (before && before !== ort) await warnen(email, "Neue Anmeldung im Betreiber-Bereich", `Gerade angemeldet: ${ort}.`);
  return kopf(packen({ e: email.toLowerCase(), s, k, von: now, bis: now + IDLE, frisch: now }), IDLE / 1000);
}

/** Einrichten, Schritt 1: Ein frischer Mail-Code beweist das Postfach. Eine offene Sitzung allein reicht nie, um den zweiten Schutz anzulegen. */
export async function einrichtenMail(email: string): Promise<{ dev?: string }> {
  const r = await requestLoginCode(email);
  if (!r.ok) throw new ZugangFehler(r.reason === "locked" ? "Zu viele Versuche. Warte 10 Minuten." : "Du hast schon 5 Codes bekommen. Nimm den neuesten aus deinem Postfach.", 429);
  return otpDevEcho() && r.devCode ? { dev: r.devCode } : {};
}
/** Schritt 2: Geheimnis für die Authenticator-App. Gilt erst, wenn ein Code daraus stimmt. */
export async function einrichten(req: Request, email: string, mailCode: string): Promise<{ secret: string; uri: string }> {
  await geprueft(req, email, async () => (/^\d{6}$/.test(mailCode) && (await verifyLoginCode(email, mailCode)).ok) || null);
  const secret = newSecret();
  await updateJson<Zugang>(zugangPfad(email), (z) => {
    if (secretOf(z)) throw new ZugangFehler("Der zweite Schutz ist schon eingerichtet.", 409);
    return { ...(z || {}), email: email.toLowerCase(), pending: seal("betreiber", secret) };
  });
  return { secret, uri: totpUri(secret, email) };
}
/** Schritt 3: Code stimmt, ab jetzt Pflicht. Die Ersatz-Codes gibt es genau einmal zu sehen, gespeichert sind nur Prüfsummen. */
export async function einrichtenFertig(req: Request, email: string, code: string): Promise<{ cookie: string; ersatz: string[] }> {
  const z = await getJson<Zugang>(zugangPfad(email)), secret = open<string>("betreiber", z?.pending);
  if (!secret || secretOf(z)) throw new ZugangFehler("Fang bitte noch einmal von vorn an.", 409);
  const step = await geprueft(req, email, async () => checkTotp(secret, code));
  const ABC = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
  const ersatz = Array.from({ length: 8 }, () => { const s = [...randomBytes(10)].map((b) => ABC[b % ABC.length]).join(""); return `${s.slice(0, 5)}-${s.slice(5)}`; });
  await putJson(zugangPfad(email), { email: email.toLowerCase(), secret: seal("betreiber", secret), since: new Date().toISOString(), last: step, codes: ersatz.map((c) => codeHash(email, c)) } satisfies Zugang);
  await protokoll(req, email, "eingerichtet");
  await warnen(email, "Zweiter Schutz ist an", "Der Betreiber-Bereich öffnet sich ab jetzt nur noch mit dem Code aus deiner Authenticator-App.");
  return { cookie: await neueSitzung(req, email), ersatz };
}

/** Code aus der App oder ein Ersatz-Code. Beide gelten genau einmal. */
async function codeNehmen(email: string, raw: string): Promise<"app" | "ersatz" | null> {
  const code = raw.trim().toUpperCase();
  let how: "app" | "ersatz" | null = null;
  await updateJson<Zugang>(zugangPfad(email), (z) => {
    how = null;
    const secret = secretOf(z);
    if (!z || !secret) return undefined;
    const step = checkTotp(secret, code, z.last || 0);
    if (step) { how = "app"; return { ...z, last: step }; }
    const h = codeHash(email, code);
    if (/^[A-Z0-9]{5}-?[A-Z0-9]{5}$/.test(code) && z.codes?.includes(h)) { how = "ersatz"; return { ...z, codes: z.codes.filter((c) => c !== h) }; }
    return undefined;
  });
  return how;
}
export async function anmelden(req: Request, email: string, code: string): Promise<string> {
  const how = await geprueft(req, email, () => codeNehmen(email, code));
  await protokoll(req, email, how === "ersatz" ? "ersatzcode" : "anmeldung");
  if (how === "ersatz") await warnen(email, "Ersatz-Code benutzt", "Im Betreiber-Bereich hat sich gerade jemand mit einem deiner Ersatz-Codes angemeldet.");
  return neueSitzung(req, email);
}
export async function abmelden(req: Request, email: string): Promise<string> {
  await updateJson<Zugang>(zugangPfad(email), (z) => (z ? { ...z, sitzung: undefined } : undefined));
  await protokoll(req, email, "abmeldung");
  return kopf("", 0);
}
/** Vor Heiklem: Code frisch? Sonst mit neuem Code bestätigen; danach gilt er wieder fünf Minuten. */
export async function frisch(req: Request, s: Extract<Stand, { stand: "drin" }>, code: unknown): Promise<string> {
  if (Date.now() - s.schein.frisch < FRESH) return s.cookie;
  if (typeof code !== "string" || !code.trim()) throw new ZugangFehler("code", 428);
  await geprueft(req, s.me.email, () => codeNehmen(s.me.email, code));
  const now = Date.now(), next = { ...s.schein, frisch: now };
  return kopf(packen(next), Math.round((next.bis - now) / 1000));
}
