/**
 * Mail-Versand über Resend mit der Festag-Template-Logik:
 * ruhige Seite, Wortmarke als Text, eine Aktion, leiser Footer.
 * In der hellen, fast farblosen Variante der App.
 * Absender: noreply@festag.app, Anzeigename aus der zentralen Marken-Stelle.
 * Ohne RESEND_API_KEY wird nicht gesendet (nur geloggt) — Key nie erfinden.
 * Anhänge (Rechnungs-/Berichts-PDF) werden als Base64 übergeben.
 */
import { BRAND, mailFrom } from "./brand";

export const MAIL_FROM = mailFrom();

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || "";

const FONT =
  "'Inter Tight', 'Inter', 'Helvetica Neue', Helvetica, Arial, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

export function esc(s: string): string {
  return String(s ?? "").replace(/[&<>\"']/g, (c) => (({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string));
}

export function mailLayout(opts: { headline: string; lead: string; ctaLabel?: string; ctaHref?: string }): string {
  const cta =
    opts.ctaLabel && opts.ctaHref
      ? `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin-top:28px;"><tr><td align="center" style="border-radius:999px;background:#111111;"><a href="${esc(opts.ctaHref)}" style="display:inline-block;padding:12px 26px;color:#ffffff;text-decoration:none;border-radius:999px;font-family:${FONT};font-weight:600;font-size:15px;">${esc(opts.ctaLabel)}</a></td></tr></table>`
      : "";
  return `<!doctype html><html><body style="margin:0;padding:0;background:#f5f5f4;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px;">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:24px;">
      <tr><td style="padding:36px 40px;">
        <div style="font-family:${FONT};font-size:16px;font-weight:700;color:#111111;">${esc(BRAND.name)}</div>
        <h1 style="font-family:${FONT};font-size:28px;line-height:1.15;font-weight:700;color:#111111;margin:28px 0 12px;">${esc(opts.headline)}</h1>
        <p style="font-family:${FONT};font-size:16px;line-height:1.55;color:#444444;margin:0;">${esc(opts.lead)}</p>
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
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`[mail] RESEND_API_KEY fehlt — Mail an ${opts.to} nicht gesendet: ${opts.subject}`);
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: MAIL_FROM,
        to: [opts.to],
        subject: opts.subject,
        html: opts.html,
        attachments: opts.attachments?.map((a) => ({ filename: a.filename, content: a.contentBase64 })),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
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
