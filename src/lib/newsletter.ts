/**
 * Newsletter (Stefan, 19.12.2026): Anmeldung mit Bestätigung per Mail (Double-Opt-in), Abmeldung per Link.
 * Gespeichert wird je Adresse ein Datensatz in der Speicher-Schicht (tmax/newsletter/<hash>.json).
 * Erst nach der Bestätigung geht die Adresse als Kontakt an Resend (Segment aus RESEND_NEWSLETTER_SEGMENT).
 * Ohne RESEND_API_KEY bleibt alles gespeichert, es wird nichts vorgetäuscht.
 */
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { getJson, putJson } from "./store";

export type NewsletterAbo = {
  id: string;
  email: string;
  token: string;
  status: "pending" | "confirmed" | "unsubscribed";
  lang: string;
  page: string;
  createdAt: string;
  confirmedAt?: string;
  unsubscribedAt?: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const pfad = (id: string) => `tmax/newsletter/${id}.json`;
const idVon = (email: string) => createHash("sha256").update(email).digest("hex").slice(0, 32);

export function cleanEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim().toLowerCase();
  return v.length <= 254 && EMAIL_RE.test(v) ? v : null;
}

/** Legt die Anmeldung an oder erneuert sie. Rückgabe null, wenn die Adresse schon bestätigt ist. */
export async function newsletterAnmelden(email: string, lang: string, page: unknown): Promise<NewsletterAbo | null> {
  const id = idVon(email);
  const alt = await getJson<NewsletterAbo>(pfad(id));
  if (alt?.status === "confirmed") return null;
  const abo: NewsletterAbo = {
    id, email,
    token: randomBytes(24).toString("hex"),
    status: "pending",
    lang: ["de", "en", "pl", "ru"].includes(lang) ? lang : "de",
    page: typeof page === "string" ? page.replace(/[\u0000-\u001f\u007f<>]/g, "").slice(0, 200) : "",
    createdAt: new Date().toISOString(),
  };
  await putJson(pfad(id), abo);
  return abo;
}

const gleich = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function finden(id: unknown, token: unknown): Promise<NewsletterAbo | null> {
  if (typeof id !== "string" || typeof token !== "string" || !/^[a-f0-9]{32}$/.test(id) || !/^[a-f0-9]{48}$/.test(token)) return null;
  const abo = await getJson<NewsletterAbo>(pfad(id));
  return abo && gleich(abo.token, token) ? abo : null;
}

async function resend(method: string, path: string, body: unknown): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  try {
    const res = await fetch(`https://api.resend.com${path}`, {
    signal: AbortSignal.timeout(15_000), method, headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return res.ok;
  } catch { return false; }
}

export async function newsletterBestaetigen(id: unknown, token: unknown): Promise<NewsletterAbo | null> {
  const abo = await finden(id, token);
  if (!abo) return null;
  if (abo.status !== "confirmed") {
    abo.status = "confirmed"; abo.confirmedAt = new Date().toISOString(); delete abo.unsubscribedAt;
    await putJson(pfad(abo.id), abo);
    // Segment „Stundello Newsletter“ bei Resend (keine geheime Angabe); per Umgebungsvariable überschreibbar.
    const segment = (process.env.RESEND_NEWSLETTER_SEGMENT || "25433dae-5a30-4aeb-9108-796ea719b152").trim();
    await resend("POST", "/contacts", { email: abo.email, unsubscribed: false, ...(segment ? { segments: [{ id: segment }] } : {}) });
  }
  return abo;
}

export async function newsletterAbmelden(id: unknown, token: unknown): Promise<NewsletterAbo | null> {
  const abo = await finden(id, token);
  if (!abo) return null;
  if (abo.status !== "unsubscribed") {
    abo.status = "unsubscribed"; abo.unsubscribedAt = new Date().toISOString();
    await putJson(pfad(abo.id), abo);
    await resend("PATCH", `/contacts/${encodeURIComponent(abo.email)}`, { unsubscribed: true });
  }
  return abo;
}
