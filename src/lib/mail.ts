/**
 * Mail-Versand über Resend im Schifta-Look (Stefans Ansage 11.12.2026,
 * 05:38 Uhr: „Mails gleich branden auf Schifta"): Kopf mit Blob-Zeichen
 * + Produktname, Akzent Schifta-Blau (#2545D3), ruhiges einspaltiges
 * Layout, eine Aktion, Fußzeile mit Produktname. Absender steht in der
 * zentralen Marken-Stelle (lib/brand): „Schifta <noreply@festag.app>" —
 * die Festag-Domain ist nur der Übergang im Hintergrund (eigene Domain
 * noch nicht verifiziert) und taucht in Betreff, Text und Gestaltung
 * nicht auf. Ohne RESEND_API_KEY wird nicht gesendet — Key nie erfinden.
 * Anhänge (Rechnungs-/Berichts-PDF) werden als Base64 übergeben.
 *
 * Bündel 7: Der Versand läuft über die Mail-Warteschlange
 * (lib/mailqueue) — sendMail() reiht die Mail ein und versucht sie
 * sofort; schlägt das fehl (oder fehlt der Schlüssel), bleibt sie
 * „pending" und der Hintergrund-Job versucht es erneut. Die Rückgabe
 * bleibt ehrlich: true heißt wirklich versendet.
 */
import { BRAND, mailFrom } from "./brand";
import { enqueueMail } from "./mailqueue";

export const MAIL_FROM = mailFrom();

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "";

const FONT =
  "'Inter Tight', 'Inter', 'Helvetica Neue', Helvetica, Arial, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

export function esc(s: string): string {
  return String(s ?? "").replace(/[&<>\"']/g, (c) => (({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string));
}

export function mailLayout(opts: {
  headline: string;
  lead: string;
  /** Weitere Absätze unter dem Lead (werden escaped). */
  more?: string[];
  /** Rohes HTML unter dem Lead (z. B. der große Anmelde-Code). */
  extra?: string;
  ctaLabel?: string;
  ctaHref?: string;
}): string {
  const cta =
    opts.ctaLabel && opts.ctaHref
      ? `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin-top:28px;"><tr><td align="center" style="border-radius:999px;background:${BRAND.accent};"><a href="${esc(opts.ctaHref)}" style="display:inline-block;padding:12px 26px;color:#ffffff;text-decoration:none;border-radius:999px;font-family:${FONT};font-weight:600;font-size:15px;">${esc(opts.ctaLabel)}</a></td></tr></table>`
      : "";
  const more = (opts.more || [])
    .map(
      (p) =>
        `<p style="font-family:${FONT};font-size:16px;line-height:1.55;color:#444444;margin:14px 0 0;">${esc(p)}</p>`,
    )
    .join("");
  // Kopf: nur die Wortmarke als Text (Logo-Entscheid 11.12.2026 —
  // kein Zeichen mehr, auch nicht in Mails).
  const mark = "";
  return `<!doctype html><html><body style="margin:0;padding:0;background:#f5f5f4;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px;">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:24px;">
      <tr><td style="padding:36px 40px;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>${mark}<td style="font-family:${FONT};font-size:17px;font-weight:700;color:#111111;">${esc(BRAND.name)}</td></tr></table>
        <div style="width:34px;height:3px;border-radius:2px;background:${BRAND.accent};margin-top:18px;"></div>
        <h1 style="font-family:${FONT};font-size:28px;line-height:1.15;font-weight:700;color:#111111;margin:22px 0 12px;">${esc(opts.headline)}</h1>
        <p style="font-family:${FONT};font-size:16px;line-height:1.55;color:#444444;margin:0;">${esc(opts.lead)}</p>
        ${opts.extra || ""}${more}
        ${cta}
        <p style="font-family:${FONT};font-size:12.5px;color:#999999;margin:36px 0 0;">${esc(BRAND.name)} — ${esc(BRAND.tagline)}</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}

export type MailAttachment = { filename: string; contentBase64: string };

export async function sendMail(opts: {
  to: string;
  subject: string;
  html: string;
  attachments?: MailAttachment[];
}): Promise<boolean> {
  // Demo-Schutz (serverseitig): An Beispiel-Adressen (beispiel.de) wird
  // NIE eine echte Mail verschickt — der Demo-Zugang bleibt folgenlos.
  if (/@beispiel\.de$/i.test(String(opts.to || "").trim())) return false;
  return enqueueMail(opts);
}

/**
 * Einmal-Code für die passwortlose Anmeldung (Stefan, 11.12.2026):
 * Der Code steht groß und klar in der Mail, 10 Minuten gültig.
 * Absender wie immer: Schifta <noreply@festag.app> (über sendMail).
 */
export async function sendLoginCodeMail(email: string, code: string): Promise<void> {
  await sendMail({
    to: email,
    subject: `Dein Anmelde-Code: ${code}`,
    html: mailLayout({
      headline: "Dein Anmelde-Code",
      lead: "Gib diesen Code in der App ein — er ist 10 Minuten gültig und funktioniert nur einmal. Du hast keinen Code angefordert? Dann ignoriere diese Mail einfach.",
      ctaLabel: undefined,
      ctaHref: undefined,
      extra: `<p style="margin:18px 0 4px;font-size:34px;font-weight:800;letter-spacing:8px;color:#171410;">${code}</p>`,
    }),
  });
}

export async function sendWelcomeMail(name: string, email: string): Promise<void> {
  const first = name.split(" ")[0] || name;
  await sendMail({
    to: email,
    subject: `Willkommen bei ${BRAND.name}`,
    html: mailLayout({
      headline: `Hallo ${first}, dein Konto ist bereit.`,
      lead: "Ab jetzt erfasst du deine Arbeitszeiten mit einem Tipp — Start, Pause, Stopp, inklusive Standort. Kein Zettel, kein Nachtragen am Abend.",
      ctaLabel: APP_URL ? `${BRAND.name} öffnen` : undefined,
      ctaHref: APP_URL ? `${APP_URL}/app` : undefined,
    }),
  });
}

/**
 * Firmen-Einladung per Mail. Gibt ehrlich zurück, ob die Mail wirklich
 * rausging (false = kein RESEND_API_KEY gesetzt → „Versand ausstehend").
 */
export async function sendInviteMail(opts: {
  to: string;
  companyName: string;
  inviterName: string;
  code: string;
}): Promise<boolean> {
  return sendMail({
    to: opts.to,
    subject: `Einladung: ${opts.companyName} auf ${BRAND.name}`,
    html: mailLayout({
      headline: `${opts.inviterName} lädt dich zu ${opts.companyName} ein.`,
      lead: `Erstelle ein kostenloses Konto und tritt der Firma mit diesem Code bei: ${opts.code}. Den Code gibst du nach der Anmeldung unter „Heute" bzw. im Team-Bereich ein.`,
      ctaLabel: APP_URL ? `${BRAND.name} öffnen` : undefined,
      ctaHref: APP_URL ? `${APP_URL}/register` : undefined,
    }),
  });
}

/**
 * Mitarbeiter-Zugang per Mail (Bündel 3, Pland-Muster): EINE Mail mit
 * allem — Login-Link (füllt die Identifikationsnummer vor),
 * Identifikationsnummer und vorläufigem Passwort. Gibt ehrlich zurück,
 * ob die Mail rausging (false = kein RESEND_API_KEY → der Admin sieht
 * die Zugangsdaten in der App und kann sie persönlich übergeben).
 */
export async function sendAccessMail(opts: {
  to: string;
  name: string;
  companyName: string;
  loginId: string;
  tempPassword: string;
  expiresAt: string;
}): Promise<boolean> {
  const first = opts.name.split(" ")[0] || opts.name;
  const expiry = new Date(opts.expiresAt).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });
  return sendMail({
    to: opts.to,
    subject: `Dein Zugang zu ${opts.companyName} auf ${BRAND.name}`,
    html: mailLayout({
      headline: `Hallo ${first}, dein Zugang ist bereit.`,
      lead: `${opts.companyName} hat dir einen Zugang zu ${BRAND.name} angelegt. Klicke auf den Link, um ${BRAND.name} zu öffnen und dich einzuloggen. Deine Identifikationsnummer: ${opts.loginId} · Dein vorläufiges Passwort: ${opts.tempPassword}. Beim ersten Login vergibst du dein eigenes Passwort — das vorläufige gilt bis zum ${expiry} und nur bis zur Passwort-Vergabe.`,
      ctaLabel: APP_URL ? "Klicke hier, um dich einzuloggen" : undefined,
      ctaHref: APP_URL ? `${APP_URL}/login?id=${encodeURIComponent(opts.loginId)}` : undefined,
    }),
  });
}
