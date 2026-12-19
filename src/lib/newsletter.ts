/**
 * Newsletter (Stefan, 19.12.2026): Anmeldung mit Double-Opt-In, Abmeldung mit
 * einem Klick, Entwurf aus den neuen Blog-Beiträgen. Versendet wird NIE
 * automatisch: Das Team prüft den Entwurf, schickt sich eine Probe und gibt
 * den Versand selbst frei (api/admin/newsletter).
 *
 * Gespeichert wird je Adresse ein Datensatz tmax/newsletter/<sha256(adresse)>.json.
 * Die Tokens in den Links sind `<id>.<geheimnis>`; das Geheimnis liegt nur im Datensatz.
 */
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { getJson, listJson, putJson } from "./store";
import { appBaseUrl } from "./appurl";
import { esc, mailLayout, sendMail } from "./mail";
import { ARTICLES, type Article } from "./wissen";

export type Subscriber = {
  id: string;
  email: string;
  status: "pending" | "active" | "unsubscribed";
  confirmSecret: string;
  unsubSecret: string;
  source: string;
  createdAt: string;
  confirmedAt?: string;
  unsubscribedAt?: string;
};

const PREFIX = "tmax/newsletter/";
const META = "tmax/newsletter-meta/sent.json";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const emailId = (email: string) => createHash("sha256").update(email).digest("hex");
const secret = () => randomBytes(24).toString("hex");
const path = (id: string) => `${PREFIX}${id}.json`;

export function cleanEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim().toLowerCase();
  return v.length <= 254 && EMAIL_RE.test(v) && !/@beispiel\.de$/.test(v) ? v : null;
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const link = (kind: "bestaetigen" | "abmelden", id: string, s: string) => `${appBaseUrl()}/api/newsletter/${kind}?t=${id}.${s}`;

/** Anmelden: schickt die Bestätigungs-Mail. Wer schon aktiv ist, bekommt keine zweite (und der Aufrufer erfährt es nicht). */
export async function subscribe(email: string, source: string): Promise<void> {
  const id = emailId(email);
  const old = await getJson<Subscriber>(path(id));
  if (old?.status === "active") return;
  const rec: Subscriber = {
    id, email, status: "pending",
    confirmSecret: secret(), unsubSecret: old?.unsubSecret || secret(),
    source: old?.source || source.slice(0, 60),
    createdAt: old?.createdAt || new Date().toISOString(),
  };
  await putJson(path(id), rec);
  await sendMail({
    to: email,
    allowInDemo: true,
    subject: "Bitte bestätige deine Anmeldung zum Stundello-Newsletter",
    html: mailLayout({
      headline: "Ein Klick noch.",
      lead: "Du hast dich für den Stundello-Newsletter angemeldet. Mit einem Klick bestätigst du, dass die Adresse dir gehört.",
      more: ["Wir schreiben nur, wenn es etwas Neues gibt: Beiträge zu Lohn, Recht und Planung in der Gebäudereinigung und Neuerungen in Stundello. Hast du dich nicht angemeldet, ignoriere diese Mail. Dann passiert nichts."],
      ctaLabel: "Anmeldung bestätigen",
      ctaHref: link("bestaetigen", id, rec.confirmSecret),
    }),
  }).catch(() => false);
}

async function byToken(t: string, field: "confirmSecret" | "unsubSecret"): Promise<Subscriber | null> {
  const [id, s] = String(t || "").split(".");
  if (!/^[0-9a-f]{64}$/.test(id || "") || !s) return null;
  const rec = await getJson<Subscriber>(path(id));
  return rec && same(rec[field], s) ? rec : null;
}

export async function confirm(t: string): Promise<boolean> {
  const rec = await byToken(t, "confirmSecret");
  if (!rec) return false;
  if (rec.status !== "active") await putJson(path(rec.id), { ...rec, status: "active", confirmedAt: new Date().toISOString() });
  return true;
}

export async function unsubscribe(t: string): Promise<boolean> {
  const rec = await byToken(t, "unsubSecret");
  if (!rec) return false;
  if (rec.status !== "unsubscribed") await putJson(path(rec.id), { ...rec, status: "unsubscribed", unsubscribedAt: new Date().toISOString() });
  return true;
}

export const listSubscribers = () => listJson<Subscriber>(PREFIX);
export const activeSubscribers = async () => (await listSubscribers()).filter((s) => s.status === "active");

/* ── Entwurf aus den Blog-Beiträgen ────────────────────────────────── */

type Sent = { slugs: string[]; digests: string[] };
export const readSent = async (): Promise<Sent> => (await getJson<Sent>(META)) || { slugs: [], digests: [] };

/** Entwurf: die neuesten Beiträge, die noch in keinem Newsletter waren (höchstens 5). */
export async function draft() {
  const sent = await readSent();
  const articles = ARTICLES.filter((a) => !sent.slugs.includes(a.slug)).slice(0, 5);
  const id = createHash("sha256").update(articles.map((a) => a.slug).join("|")).digest("hex").slice(0, 16);
  const subject = articles.length === 1 ? articles[0].title : `Neu bei Stundello: ${articles.length} Beiträge für deine Reinigungsfirma`;
  return { id, subject, articles, alreadySent: sent.digests.includes(id) };
}

function item(a: Article): string {
  const url = `${appBaseUrl()}/blog/${a.slug}`;
  return `<p style="margin:0 0 22px;"><span style="font-size:13px;color:#8a90a8;">${esc(a.tag)} · ${esc(a.date)}</span><br><a href="${esc(url)}" style="font-size:18px;font-weight:700;color:#0d1742;text-decoration:none;">${esc(a.title)}</a><br>${esc(a.text)}<br><a href="${esc(url)}" style="color:#0a60e8;text-decoration:none;font-weight:600;">Weiterlesen</a></p>`;
}

/** Eine Mail je Empfänger, mit dessen eigenem Abmelde-Link. */
export function digestHtml(articles: Article[], unsubUrl: string): string {
  return mailLayout({
    headline: articles.length === 1 ? "Neu im Wissen" : "Neu im Wissen: die letzten Beiträge",
    leadHtml: articles.map(item).join(""),
    ctaLabel: "Alle Beiträge ansehen",
    ctaHref: `${appBaseUrl()}/blog`,
    footerHtml: `Du bekommst diese Mail, weil du den Stundello-Newsletter bestätigt hast. <a href="${esc(unsubUrl)}" style="color:#999999;">Abmelden</a>`,
  });
}

export const unsubscribeUrl = (s: Subscriber) => link("abmelden", s.id, s.unsubSecret);

/** Probe an eine Adresse des Teams (ohne Eintrag in der Liste). */
export async function sendTest(to: string): Promise<{ ok: boolean; subject: string; count: number }> {
  const d = await draft();
  const html = digestHtml(d.articles, `${appBaseUrl()}/newsletter?status=probe`);
  const ok = await sendMail({ to, subject: `[Probe] ${d.subject}`, html, allowInDemo: true });
  return { ok, subject: d.subject, count: d.articles.length };
}

/** Versand an alle bestätigten Adressen. Ein Entwurf geht höchstens einmal raus. */
export async function sendDigest(expectId: string): Promise<{ sent: number; failed: number }> {
  const d = await draft();
  if (d.id !== expectId) throw new Error("Der Entwurf hat sich geändert. Bitte neu ansehen.");
  if (!d.articles.length) throw new Error("Keine neuen Beiträge.");
  if (d.alreadySent) throw new Error("Dieser Entwurf wurde schon versendet.");
  const sent = await readSent();
  // Erst vermerken, dann senden: bricht der Lauf ab, geht nichts doppelt raus.
  await putJson(META, { slugs: [...sent.slugs, ...d.articles.map((a) => a.slug)], digests: [...sent.digests, d.id] });
  let ok = 0, failed = 0;
  for (const s of await activeSubscribers()) {
    const done = await sendMail({ to: s.email, allowInDemo: true, subject: d.subject, html: digestHtml(d.articles, unsubscribeUrl(s)) }).catch(() => false);
    done ? ok++ : failed++;
  }
  return { sent: ok, failed };
}
