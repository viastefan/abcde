/**
 * Was der Betreiber-Bereich zeigt (Zugang und Regeln: lib/betreiber.ts). Nur die hier gebauten Zeilen gehen raus, nie ein ganzer Datensatz:
 * keine Prüfsummen, Codes, Lohn- oder Gesundheitsdaten, kein Standort, kein Inhalt von Mails oder Chats. Beispiel-Konten fehlen.
 */
import { authSecretStatus, findUser, patchUser } from "./auth";
import { listeAnfragen } from "./anfragen";
import { isDemoMail } from "./demo-room";
import { listCompanies } from "./company";
import { daysLeft, listDeletions } from "./konto-loeschen";
import { lastJobReport } from "./jobs";
import { mailConfigured, resendMail, type MailJob } from "./mailqueue";
import type { NewsletterAbo } from "./newsletter";
import { listDeviceSessions, revokeOtherSessions } from "./sessions";
import { sourceLabel } from "./source";
import { listJson, storeStatus } from "./store";
import { tarifIdOf, TARIFE } from "./tarif";
import type { Company, StoredUser } from "./types";
import { betreiberMails, istBetreiber, ZugangFehler } from "./betreiber";

export type KontoZeile = { email: string; name: string; rolle: string; firma?: string; seit?: string; zuletzt?: string; ueber: string; herkunft?: string; gesperrt?: string };
export type FirmaZeile = { id: string; name: string; inhaber: string; seit?: string; tarif: string; leute: number; objekte: number; branche?: string };
export type MailZeile = { id: string; an: string; betreff: string; stand: "pending" | "sent" | "failed"; at: string; fehler?: string; versuche: number; nochmal: boolean };
export type Uebersicht = {
  me: string; ab: number; konten: KontoZeile[]; firmen: FirmaZeile[]; mails: MailZeile[]; newsletter: { bestaetigt: number; offen: number };
  loeschen: { email: string; name: string; firma: string; beantragt: string; frist: string; tage: number }[];
  tage: number[]; anfragen: number; technik: { ok: boolean; name: string; satz: string }[];
};

const real = (email?: string) => Boolean(email) && !isDemoMail(email!) && !/@beispiel\.de$/i.test(email!);
const rolle = (u: StoredUser, inhaber: Set<string>) =>
  inhaber.has(u.email.toLowerCase()) ? "Inhaber" : u.companyId || u.memberships?.length ? ({ admin: "Leitung", client: "Kunde", worker: "Mitarbeiter" } as Record<string, string>)[u.memberRole || "worker"] || "Mitarbeiter" : u.freelance ? "Selbstständig" : "Ohne Firma";

function kontoZeile(u: StoredUser, firmen: Map<string, Company>, inhaber: Map<string, Company>): KontoZeile {
  const c = firmen.get(u.companyId || "") || inhaber.get(u.email.toLowerCase());
  return {
    email: u.email, name: u.name, rolle: rolle(u, new Set(inhaber.keys())), firma: c?.name, seit: u.createdAt, zuletzt: u.lastLoginAt,
    ueber: u.oauthProvider === "apple" ? "Apple" : u.oauthProvider === "google" ? "Google" : u.invitedAt ? "Einladung" : "E-Mail", herkunft: sourceLabel(u.source) || undefined, gesperrt: u.blockedAt,
  };
}
/** Betreff ohne Codes: der Anmelde-Code steht im Betreff und geht hier niemanden etwas an. */
const ohneCode = (s: string) => s.replace(/\d{4,8}/g, "••••").slice(0, 140);
/** Codes und Links laufen ab: so eine Mail holt sich der Mensch selbst neu, die schickt hier niemand noch einmal. */
const nochmal = (m: MailJob) => m.status === "failed" && Boolean(m.html) && !m.scrub && !/code/i.test(m.subject);

async function echteKonten() {
  const [users, companies] = await Promise.all([listJson<StoredUser>("tmax/users/"), listCompanies()]);
  const firmen = companies.filter((c) => !c.demo && real(c.ownerEmail));
  const byId = new Map(firmen.map((c) => [c.id, c])), byOwner = new Map(firmen.map((c) => [c.ownerEmail.toLowerCase(), c]));
  const leute = users.filter((u) => real(u.email));
  const konten = leute.map((u) => kontoZeile(u, byId, byOwner)).sort((a, b) => (b.seit || "").localeCompare(a.seit || ""));
  return { leute, firmen, konten };
}

export async function uebersicht(me: string, ab: number): Promise<Uebersicht> {
  const [{ leute, firmen, konten }, mails, abos, anfragen, job, antraege] = await Promise.all([
    echteKonten(), listJson<MailJob>("tmax/mailqueue/"), listJson<NewsletterAbo>("tmax/newsletter/"), listeAnfragen(), lastJobReport().catch(() => null), listDeletions(),
  ]);
  const zahl = new Map<string, number>();
  for (const u of leute) for (const id of new Set([u.companyId, ...(u.memberships || []).map((m) => m.companyId)])) if (id) zahl.set(id, (zahl.get(id) || 0) + 1);
  const tag = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" }) : "");
  const tage = Array.from({ length: 30 }, (_, i) => { const d = tag(new Date(Date.now() - (29 - i) * 86400_000).toISOString()); return konten.filter((k) => tag(k.seit) === d).length; });
  const speicher = storeStatus(), geheim = authSecretStatus(), jobAlt = !job || Date.now() - Date.parse(job.at) > 26 * 3600_000;
  return {
    me, ab, konten, tage,
    loeschen: antraege.filter((r) => real(r.email)).map((r) => ({ email: r.email, name: r.name, firma: r.companyName, beantragt: r.requestedAt, frist: r.dueBy, tage: daysLeft(r) })),
    firmen: firmen.map((c) => ({
      id: c.id, name: c.name, inhaber: c.ownerEmail, seit: c.createdAt, tarif: TARIFE[tarifIdOf(c)].name, objekte: c.sites?.length || 0, branche: c.industry,
      leute: (zahl.get(c.id) || 0) + (leute.some((u) => u.email.toLowerCase() === c.ownerEmail.toLowerCase() && u.companyId !== c.id) ? 1 : 0),
    })).sort((a, b) => (b.seit || "").localeCompare(a.seit || "")),
    mails: mails.filter((m) => real(m.to)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 300)
      .map((m) => ({ id: m.id, an: m.to, betreff: ohneCode(m.subject), stand: m.status, at: m.sentAt || m.createdAt, fehler: m.status === "sent" ? undefined : m.lastError, versuche: m.attempts, nochmal: nochmal(m) })),
    newsletter: { bestaetigt: abos.filter((a) => a.status === "confirmed").length, offen: abos.filter((a) => a.status === "pending").length },
    anfragen: anfragen.filter((a) => !a.fertig).length,
    technik: [
      { name: "Anmeldungen", ok: geheim.set && geheim.strong, satz: geheim.set && geheim.strong ? "Sicher unterschrieben" : "AUTH_SECRET fehlt oder ist zu kurz" },
      { name: "Speicher", ok: speicher.durable, satz: speicher.durable ? "Daten liegen dauerhaft" : "Daten liegen nur kurz im Arbeitsspeicher" },
      { name: "Mails", ok: mailConfigured(), satz: mailConfigured() ? "Versand läuft" : "RESEND_API_KEY fehlt" },
      { name: "Tägliche Aufgaben", ok: !jobAlt && !job?.errors.length, satz: !job ? "Noch nie gelaufen" : job.errors.length ? `${job.errors.length} Fehler beim letzten Lauf` : jobAlt ? "Seit über einem Tag nicht gelaufen" : "Zuletzt ohne Fehler" },
    ],
  };
}

export type KontoDetail = KontoZeile & { firmen: string[]; geraete: { name: string; zuletzt: string }[]; selbst: boolean };
export async function kontoDetail(email: string): Promise<KontoDetail | null> {
  const u = real(email) ? await findUser(email) : null;
  if (!u) return null;
  const all = (await listCompanies()).filter((c) => !c.demo), low = u.email.toLowerCase();
  const byId = new Map(all.map((c) => [c.id, c])), byOwner = new Map(all.map((c) => [c.ownerEmail.toLowerCase(), c]));
  const ids = new Set([u.companyId, ...(u.memberships || []).map((m) => m.companyId), ...all.filter((c) => c.ownerEmail.toLowerCase() === low).map((c) => c.id)]);
  return {
    ...kontoZeile(u, byId, byOwner), selbst: istBetreiber(low), firmen: [...ids].map((id) => byId.get(id || "")?.name || "").filter(Boolean),
    geraete: (await listDeviceSessions(u.email)).slice(0, 12).map((d) => ({ name: d.device, zuletzt: d.lastSeenAt })),
  };
}

async function fremdes(email: unknown): Promise<StoredUser> {
  const u = typeof email === "string" && real(email) ? await findUser(email) : null;
  if (!u) throw new ZugangFehler("Dieses Konto gibt es nicht.", 404);
  if (betreiberMails().includes(u.email.toLowerCase())) throw new ZugangFehler("Das ist ein Betreiber-Konto. Das geht hier nicht.", 409);
  return u;
}
/** Alle Geräte abmelden: Epoche hoch, Geräte-Sitzungen weg. */
export async function rauswerfen(email: unknown): Promise<string> {
  const u = await fremdes(email);
  await patchUser(u.email, (x) => ({ ...x, sessionEpoch: (x.sessionEpoch || 0) + 1 }));
  await revokeOtherSessions(u.email);
  return u.email;
}
export async function sperren(email: unknown, on: boolean): Promise<string> {
  const u = await fremdes(email);
  await patchUser(u.email, (x) => { const { blockedAt: _weg, ...rest } = x; void _weg; return on ? { ...rest, blockedAt: new Date().toISOString() } : rest; });
  if (on) await rauswerfen(u.email);
  return u.email;
}
export async function mailNochmal(id: unknown): Promise<string> {
  const m = typeof id === "string" ? (await listJson<MailJob>("tmax/mailqueue/")).find((x) => x.id === id) : null;
  if (!m || !nochmal(m)) throw new ZugangFehler("Diese Mail lässt sich nicht noch einmal senden.", 409);
  await resendMail(m.id);
  return m.to;
}

/** Tabelle für Excel und Numbers. Zellen, die mit = + - @ beginnen, bekommen ein Hochkomma: sonst führt Excel sie als Formel aus. */
const zelle = (v: unknown) => { const s = String(v ?? "").replace(/[\r\n\t]+/g, " "); return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
const tabelle = (kopf: string[], rows: unknown[][]) => "\ufeff" + [kopf, ...rows].map((r) => r.map(zelle).join(";")).join("\r\n") + "\r\n";
const datum = (iso?: string) => (iso ? new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "short" }) : "");
export async function export_(was: unknown): Promise<{ name: string; text: string; zeilen: number }> {
  const day = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
  if (was === "konten") {
    const { konten } = await echteKonten();
    return { name: `stundello-konten-${day}.csv`, zeilen: konten.length, text: tabelle(["Name", "E-Mail", "Rolle", "Firma", "Angemeldet am", "Zuletzt da", "Über", "Herkunft"], konten.map((k) => [k.name, k.email, k.rolle, k.firma, datum(k.seit), datum(k.zuletzt), k.ueber, k.herkunft])) };
  }
  if (was === "newsletter") {
    const abos = (await listJson<NewsletterAbo>("tmax/newsletter/")).filter((a) => a.status === "confirmed");
    return { name: `stundello-newsletter-${day}.csv`, zeilen: abos.length, text: tabelle(["E-Mail", "Sprache", "Angemeldet am", "Bestätigt am"], abos.map((a) => [a.email, a.lang, datum(a.createdAt), datum(a.confirmedAt)])) };
  }
  throw new ZugangFehler("Diese Liste gibt es nicht.", 404);
}
