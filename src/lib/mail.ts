/**
 * Mail-Versand über Resend im Schifta-Look (Stefans Ansage 11.12.2026,
 * 05:38 Uhr: „Mails gleich branden auf Schifta"): Kopf mit Iris-Zeichen
 * + Produktname, Akzent Schifta-Blau (#2545D3), ruhiges einspaltiges
 * Layout, eine Aktion, Fußzeile mit Produktname. Absender steht in der
 * zentralen Marken-Stelle (lib/brand): „Schifta <noreply@festag.app>" —
 * die Festag-Domain ist nur der Übergang im Hintergrund (eigene Domain
 * noch nicht verifiziert) und taucht in Betreff, Text und Gestaltung
 * nicht auf. Ohne RESEND_API_KEY wird nicht gesendet — Key nie erfinden.
 * Anhänge (Rechnungs-/Berichts-PDF) werden als Base64 übergeben.
 *
 * Detail-Stand nach dem Festag-Vorbild (Nr. 125): Jede Mail trägt einen
 * Preheader (Vorschau-Zeile im Postfach), Code-/Einladungs-Mails einen
 * Sicherheits-Hinweis am Fuß, und vorbereitetes HTML läuft über
 * `leadHtml` statt durch die Escape-Strecke des Klartext-Leads.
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
  "'Manrope', 'Helvetica Neue', Helvetica, Arial, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

export function esc(s: string): string {
  return String(s ?? "").replace(/[&<>\"']/g, (c) => (({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string));
}

export function mailLayout(opts: {
  headline: string;
  /** Vorschau-Zeile im Postfach (unsichtbar im Mail-Text selbst). */
  preheader?: string;
  /** Klartext-Lead — wird escaped. Entweder lead oder leadHtml setzen. */
  lead?: string;
  /** Vorbereitetes HTML als Lead (z. B. Bericht-Zusammenfassung mit
   *  Zeilenumbrüchen) — wird NICHT escaped; der Aufrufer escaped die
   *  Nutzwerte darin selbst. */
  leadHtml?: string;
  /** Weitere Absätze unter dem Lead (werden escaped). */
  more?: string[];
  /** Rohes HTML unter dem Lead (z. B. der große Anmelde-Code). */
  extra?: string;
  /** Sicherheits-Hinweis am Fuß (Code-/Einladungs-Mails, Festag-Muster). */
  securityNote?: string;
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
  const preheader = opts.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;opacity:0;">${esc(opts.preheader)}</div>`
    : "";
  const leadHtml = opts.leadHtml
    ? `<div style="font-family:${FONT};font-size:16px;line-height:1.55;color:#444444;margin:0;">${opts.leadHtml}</div>`
    : `<p style="font-family:${FONT};font-size:16px;line-height:1.55;color:#444444;margin:0;">${esc(opts.lead || "")}</p>`;
  const securityNote = opts.securityNote
    ? `<p style="font-family:${FONT};font-size:12.5px;line-height:1.5;color:#999999;margin:28px 0 0;">${esc(opts.securityNote)}</p>`
    : "";
  // Kopf: IRIS-Zeichen + Wortmarke (Logo-Entscheid 16:39 Uhr — die
  // Punkte-Kugel ist das Logo, auch in Mails; Bild vom eigenen Server,
  // Text-Wortmarke bleibt als Fallback daneben stehen).
  const mark = APP_URL
    ? `<td style="padding-right:10px;"><img src="${APP_URL}/icons/icon-192.png" width="30" height="30" alt="" style="display:block;border-radius:8px;" /></td>`
    : "";
  return `<!doctype html><html><body style="margin:0;padding:0;background:#f5f5f4;">${preheader}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px;">
    <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:24px;">
      <tr><td style="padding:36px 40px;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>${mark}<td style="font-family:${FONT};font-size:17px;font-weight:700;color:#111111;">${esc(BRAND.name)}</td></tr></table>
        <div style="width:34px;height:3px;border-radius:2px;background:${BRAND.accent};margin-top:18px;"></div>
        <h1 style="font-family:${FONT};font-size:28px;line-height:1.15;font-weight:700;color:#111111;margin:22px 0 12px;">${esc(opts.headline)}</h1>
        ${leadHtml}
        ${opts.extra || ""}${more}
        ${cta}${securityNote}
        <p style="font-family:${FONT};font-size:12.5px;color:#999999;margin:36px 0 0;">${esc(BRAND.name)} — ${esc(BRAND.tagline)}</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}

export type MailAttachment = { filename: string; contentBase64: string };

/** Sicherheits-Hinweis für alle Mails mit Code oder Zugangs-Link
 *  (Festag-Muster: steht auf jeder solchen Mail, immer gleich). */
export const MAIL_SECURITY_NOTE =
  "Sicherheit: Schifta fragt dich nie per E-Mail nach deinem Anmelde-Code oder anderen Zugangsdaten — gib den Code an niemanden weiter.";

/** Läuft die aktuelle Anfrage in einer Demo-Sitzung? (ausserhalb einer
 *  Anfrage, z. B. Cron, gibt es keine Sitzung → false) */
async function requestIsDemo(): Promise<boolean> {
  try {
    const { cookies } = await import("next/headers");
    const { readSessionToken, SESSION_COOKIE } = await import("./auth");
    const jar = await cookies();
    return Boolean(readSessionToken(jar.get(SESSION_COOKIE)?.value)?.demo);
  } catch {
    return false;
  }
}

export async function sendMail(opts: {
  to: string;
  subject: string;
  html: string;
  attachments?: MailAttachment[];
  /** Anmelde-Mails (Code, Willkommen) dürfen auch aus einer Demo-Sitzung raus. */
  allowInDemo?: boolean;
}): Promise<boolean> {
  // Demo-Schutz (serverseitig): An Beispiel-Adressen (beispiel.de) wird
  // NIE eine echte Mail verschickt — der Demo-Zugang bleibt folgenlos.
  if (/@beispiel\.de$/i.test(String(opts.to || "").trim())) return false;
  // Sicherheits-Prüfung (13.12.2026): Aus einer Demo-Sitzung geht keine
  // Mail an frei eingetippte Adressen (Rechnungen, Einladungen, Berichte)
  // — sonst konnte jeder Besucher über unseren Absender Mails verschicken.
  if (!opts.allowInDemo && (await requestIsDemo())) return false;
  const { allowInDemo: _a, ...mail } = opts;
  return enqueueMail(mail);
}

/**
 * Einmal-Code für die passwortlose Anmeldung (Stefan, 11.12.2026):
 * Der Code steht groß und klar in der Mail, 10 Minuten gültig.
 * Absender wie immer: Schifta <noreply@festag.app> (über sendMail).
 */
export async function sendLoginCodeMail(email: string, code: string): Promise<void> {
  await sendMail({
    allowInDemo: true,
    to: email,
    subject: `Dein Anmelde-Code: ${code}`,
    html: mailLayout({
      headline: "Dein Anmelde-Code",
      preheader: "Dein Code ist 10 Minuten gültig und funktioniert nur einmal.",
      lead: "Gib diesen Code in der App ein — er ist 10 Minuten gültig und funktioniert nur einmal. Du hast keinen Code angefordert? Dann ignoriere diese Mail einfach.",
      securityNote: MAIL_SECURITY_NOTE,
      ctaLabel: undefined,
      ctaHref: undefined,
      // Code-Design (Stefan, 16:20 Uhr): Der Code als ruhige, große
      // Ziffern-Gruppe in einer weichen Blau-Fläche — auf einen Blick
      // ablesbar und in die App übertragbar (dort 6 Ziffern-Felder).
      extra: `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 6px;"><tr><td align="center" style="background:#EEF1FD;border-radius:18px;padding:20px 34px;"><span style="font-family:${FONT};font-size:40px;font-weight:800;letter-spacing:10px;color:#2545D3;">${code}</span></td></tr></table><p style="font-family:${FONT};font-size:13.5px;font-weight:600;color:#67635c;margin:8px 0 0;">Einfach in der App eintippen oder einfügen — der Code füllt alle Felder.</p>`,
    }),
  });
}

export async function sendWelcomeMail(name: string, email: string): Promise<void> {
  const first = name.split(" ")[0] || name;
  await sendMail({
    allowInDemo: true,
    to: email,
    subject: `Willkommen bei ${BRAND.name}`,
    html: mailLayout({
      headline: `Hallo ${first}, dein Konto ist bereit.`,
      preheader: "Dein Konto ist bereit — Arbeitszeiten mit einem Tipp erfassen.",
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
      preheader: `${opts.inviterName} lädt dich zu ${opts.companyName} ein — mit dem Code in dieser Mail.`,
      lead: `Erstelle ein kostenloses Konto und tritt der Firma mit diesem Code bei: ${opts.code}. Den Code gibst du nach der Anmeldung unter „Heute" bzw. im Team-Bereich ein.`,
      securityNote: MAIL_SECURITY_NOTE,
      ctaLabel: APP_URL ? `${BRAND.name} öffnen` : undefined,
      ctaHref: APP_URL ? `${APP_URL}/register` : undefined,
    }),
  });
}

/**
 * Einladung per Mail mit echtem Einladungs-LINK (Stefan, 23:52 Uhr):
 * Der Button führt auf /einladung/<token> — die App ERKENNT die
 * Einladung dort automatisch (Firma + Rolle stehen schon fest), das
 * Konto entsteht im selben Ablauf per Code-Anmeldung; existiert die
 * E-Mail schon, läuft es als normale Anmeldung + Beitritt weiter,
 * ganz ohne Code-Eintippen von Hand.
 */
export async function sendInviteLinkMail(opts: {
  to: string;
  companyName: string;
  inviterName: string;
  url: string;
}): Promise<boolean> {
  return sendMail({
    to: opts.to,
    subject: `Einladung: ${opts.companyName} auf ${BRAND.name}`,
    html: mailLayout({
      headline: `${opts.inviterName} lädt dich zu ${opts.companyName} ein.`,
      preheader: `${opts.inviterName} lädt dich zu ${opts.companyName} ein — die App erkennt deine Einladung automatisch.`,
      lead: `Tippe auf den Button — deine Einladung wird in der App automatisch erkannt. Du meldest dich nur kurz mit deiner E-Mail an (Code per Mail, kein Passwort), und dein Konto ist dabei.`,
      securityNote: MAIL_SECURITY_NOTE,
      ctaLabel: "Einladung annehmen",
      ctaHref: opts.url,
    }),
  });
}

/**
 * Mitarbeiter-Einladung per Mail (passwortlos): Die Firma hat das
 * Konto angelegt; die Anmeldung läuft über die E-Mail selbst —
 * Code anfordern, Code eingeben, drin. Keine Zugangsdaten in der
 * Mail, nichts weiterzugeben. Gibt ehrlich zurück, ob die Mail
 * rausging (false = kein RESEND_API_KEY konfiguriert).
 */
export async function sendMemberInviteMail(opts: {
  to: string;
  name: string;
  companyName: string;
}): Promise<boolean> {
  const first = opts.name.split(" ")[0] || opts.name;
  return sendMail({
    to: opts.to,
    subject: `Dein Zugang zu ${opts.companyName} auf ${BRAND.name}`,
    html: mailLayout({
      headline: `Hallo ${first}, dein Zugang ist bereit.`,
      preheader: `${opts.companyName} hat dir einen Zugang angelegt — Anmeldung nur mit deiner E-Mail, ohne Passwort.`,
      lead: `${opts.companyName} hat dir einen Zugang zu ${BRAND.name} angelegt. So kommst du rein: ${BRAND.name} öffnen, deine E-Mail-Adresse eingeben und den Anmelde-Code anfordern — der Code kommt per Mail zu dir, ganz ohne Passwort.`,
      securityNote: MAIL_SECURITY_NOTE,
      ctaLabel: APP_URL ? `${BRAND.name} öffnen` : undefined,
      ctaHref: APP_URL ? `${APP_URL}/login` : undefined,
    }),
  });
}
