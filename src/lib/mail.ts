/**
 * Mail-Versand über Resend im Stundello-Look (Stefans Ansage 11.12.2026,
 * 05:38 Uhr: „Mails gleich branden auf Stundello"): Kopf mit Iris-Zeichen
 * + Produktname, Akzent Stundello-Blau (#121314), ruhiges einspaltiges
 * Layout, eine Aktion, Fußzeile mit Produktname. Absender steht in der
 * zentralen Marken-Stelle (lib/brand): noreply@stundello.com. festag.app
 * ist nur der Ersatz, falls Resend ablehnt, und taucht in Betreff, Text
 * und Gestaltung nicht auf. Ohne RESEND_API_KEY wird nicht gesendet — Key nie erfinden.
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
 *
 * Mail-Regeln (Stefan, 13.12.2026 — gelten für JEDE Mail aus Stundello):
 *  - Absender aus lib/brand (MAIL_ADDRESS), nie eine Domain, die bei
 *    Resend nicht bestätigt ist. Antworten gehen an die Kontaktadresse,
 *    außer bei Mails einer Firma an ihre Kunden (replyTo: null).
 *  - Wenig Text, kurze Sätze, ehrlicher Betreff, keine erfundenen
 *    Fakten, korrekte Umlaute (ä, ö, ü, ß — kein ae/oe/ue).
 *  - Schlichte Anrede („Hallo Kerstin,") und schlichter Gruß
 *    („Viele Grüße" + Absender) — kein Formalismus.
 *  - Keine Passwörter, Schlüssel oder Beitritts-Codes in Mails; einzige
 *    Ausnahme ist der Anmelde-Code selbst, den die Person angefordert hat.
 *  - Jede Mail hat zusätzlich eine Klartext-Fassung (lib/mailqueue).
 */
import { BRAND, mailFrom } from "./brand";
import { enqueueMail } from "./mailqueue";
import { appBaseUrl } from "./appurl";

export const MAIL_FROM = mailFrom();

const APP_URL = appBaseUrl();
/** Neues Stundello-Logo (S-Zeichen + Wortmarke) als PNG, weil Mailprogramme kein SVG zeigen (18.12.2026). */
const MAIL_LOGO = `${APP_URL || "https://www.stundello.de"}/brand/mail-logo-klar.png`;
const MAIL_LOGO_DARK = `${APP_URL || "https://www.stundello.de"}/brand/mail-logo-klar-hell.png`;
/** Farben wie in der App (Stefan, 26.12.2026, 11:21): neutraler Grund, weiße Karte mit Haarlinie, Graublau für Tasten, Tinte für Text. */
const MAIL_BLUE = "#4b9bf0";
const MAIL_INK = "#141414";

const FONT =
  "'Manrope', 'Helvetica Neue', Helvetica, Arial, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

export function esc(s: string): string {
  return String(s ?? "").replace(/[&<>\"']/g, (c) => (({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string));
}

export function mailLayout(opts: {
  headline: string;
  /** Schlichte Anrede über dem Text — der Vorname, z. B. „Kerstin". */
  greetName?: string;
  /** Gruß am Ende (Mail-Regeln: „Viele Grüße" + Absender). Standard:
   *  der Produktname; Kunden-Mails setzen den Firmennamen. */
  signoff?: string;
  /** Grußformel in der Sprache der Mail, sonst „Viele Grüße". */
  greet?: string;
  /** Ein ganzer Brief mit eigener Anrede und eigenem Gruß (Antwort des Teams): Klartext, wird escaped, Umbrüche bleiben. */
  brief?: string;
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
  /** Persönliche Antwort: rundes Foto neben der Überschrift (absolute Adresse, PNG). Nur wenn wirklich ein Mensch schreibt. */
  foto?: string;
}): string {
  const cta =
    opts.ctaLabel && opts.ctaHref
      ? `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin-top:28px;"><tr><td align="center" style="border-radius:999px;background:${MAIL_BLUE};"><a href="${esc(opts.ctaHref)}" style="display:inline-block;padding:12px 26px;color:#ffffff;text-decoration:none;border-radius:999px;font-family:${FONT};font-weight:600;font-size:15px;">${esc(opts.ctaLabel)}</a></td></tr></table>`
      : "";
  const more = (opts.more || [])
    .map(
      (p) =>
        `<p class="m-t" style="font-family:${FONT};font-size:16px;line-height:1.55;color:#4a4a4a;margin:14px 0 0;">${esc(p)}</p>`,
    )
    .join("");
  const preheader = opts.preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;opacity:0;">${esc(opts.preheader)}</div>`
    : "";
  const lead = opts.brief ? esc(opts.brief).replace(/\n/g, "<br>") : opts.leadHtml;
  const leadHtml = lead
    ? `<div class="m-t" style="font-family:${FONT};font-size:16px;line-height:1.55;color:#4a4a4a;margin:0;">${lead}</div>`
    : `<p class="m-t" style="font-family:${FONT};font-size:16px;line-height:1.55;color:#4a4a4a;margin:0;">${esc(opts.lead || "")}</p>`;
  const greeting = opts.greetName
    ? `<p class="m-t" style="font-family:${FONT};font-size:16px;line-height:1.55;color:#4a4a4a;margin:0 0 14px;">Hallo ${esc(opts.greetName)},</p>`
    : "";
  const signoff = opts.brief ? "" : `<p class="m-t" style="font-family:${FONT};font-size:16px;line-height:1.55;color:#4a4a4a;margin:28px 0 0;">${esc(opts.greet || "Viele Grüße")}<br>${esc(opts.signoff || BRAND.name)}</p>`;
  const securityNote = opts.securityNote
    ? `<p class="m-s" style="font-family:${FONT};font-size:12.5px;line-height:1.5;color:#7a7a7a;margin:28px 0 0;">${esc(opts.securityNote)}</p>`
    : "";
  const h1 = (margin: string, size: number) => `<h1 class="m-h" style="font-family:${FONT};font-size:${size}px;line-height:1.2;font-weight:700;letter-spacing:-0.02em;color:#141414;margin:${margin};">${esc(opts.headline)}</h1>`;
  const kopf = opts.foto
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 22px;"><tr><td width="72" style="width:72px;vertical-align:middle;"><img src="${esc(opts.foto)}" width="72" height="72" alt="" style="display:block;border:0;width:72px;height:72px;"></td><td style="padding-left:16px;vertical-align:middle;">${h1("0", 21)}</td></tr></table>`
    : h1("24px 0 12px", 24);
  // Kopf: S und Schriftzug, dasselbe Logo wie auf der Website.
  return `<!doctype html><html><head><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><style>@media (prefers-color-scheme: dark){.m-bg{background:#050607!important}.m-card{background:#191a1b!important;border-color:#191a1b!important}.m-h,.m-t strong{color:#f1f3f8!important}.m-t{color:#aad1fb!important}.m-s{color:#909192!important}.m-code{background:#2284ec!important}.m-code span{color:#f1f3f8!important}.m-step{background:#212223!important}.m-light{display:none!important;max-height:0!important}.m-darkimg{display:block!important;max-height:none!important}}.m-darkimg{display:none;max-height:0}</style></head><body class="m-bg" style="margin:0;padding:0;background:#f7f7f7;">${preheader}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 10px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="m-card" style="width:100%;max-width:560px;background:#ffffff;border:1px solid #ebebeb;border-radius:24px;">
      <tr><td style="padding:28px 22px;word-break:break-word;overflow-wrap:anywhere;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="font-family:${FONT};font-size:21px;font-weight:800;color:#141414;letter-spacing:-0.02em;"><img class="m-light" src="${MAIL_LOGO}" width="134" height="28" alt="${esc(BRAND.name)}" style="display:block;border:0;outline:none;text-decoration:none;height:28px;width:134px;"><img class="m-darkimg" src="${MAIL_LOGO_DARK}" width="134" height="28" alt="" style="border:0;outline:none;text-decoration:none;height:28px;width:134px;"></td></tr></table>
        ${kopf}
        ${greeting}${leadHtml}
        ${opts.extra || ""}${more}
        ${cta}${signoff}${securityNote}
        <p class="m-s" style="font-family:${FONT};font-size:12.5px;color:#7a7a7a;margin:36px 0 0;">${esc(BRAND.name)} — ${esc(BRAND.tagline)}</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
}

export type MailAttachment = { filename: string; contentBase64: string };

/** Sicherheits-Hinweis für alle Mails mit Code oder Zugangs-Link
 *  (Festag-Muster: steht auf jeder solchen Mail, immer gleich). */
export const MAIL_SECURITY_NOTE =
  "Sicherheit: Stundello fragt dich nie per E-Mail nach deinem Anmelde-Code oder anderen Zugangsdaten — gib den Code an niemanden weiter.";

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
  /** Mail trägt einen länger gültigen Code: Nach dem Versand bleibt ihr Inhalt nicht in der Warteschlange liegen. */
  scrubAfterSend?: boolean;
  /** Wohin Antworten gehen. Ohne Angabe: Kontaktadresse von Stundello; null: keine Antwortadresse (Mails einer Firma an ihre Kunden). */
  replyTo?: string | null;
  /** Andere Absenderadresse auf stundello.com, z. B. info@ für persönliche Antworten. */
  from?: string;
  /** Anderer Anzeigename im Absender, z. B. „Stefan von Stundello". */
  fromName?: string;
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
 * Der Code steht groß und klar in der Mail, 5 Minuten gültig.
 * Absender wie immer aus lib/brand (über sendMail).
 */
export async function sendLoginCodeMail(email: string, code: string): Promise<void> {
  await sendMail({
    allowInDemo: true,
    to: email,
    subject: `Dein Anmelde-Code: ${code}`,
    html: mailLayout({
      headline: "Dein Anmelde-Code",
      preheader: "Dein Code ist 5 Minuten gültig und funktioniert nur einmal.",
      lead: "Gib diesen Code in der App ein. Er gilt 5 Minuten und nur einmal. Du hast keinen Code angefordert? Dann ignoriere diese Mail.",
      securityNote: MAIL_SECURITY_NOTE,
      ctaLabel: undefined,
      ctaHref: undefined,
      // Code-Design (Stefan, 16:20 Uhr): Der Code als ruhige, große
      // Ziffern-Gruppe in einer weichen Blau-Fläche — auf einen Blick
      // ablesbar und in die App übertragbar (dort 6 Ziffern-Felder).
      extra: `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 6px;"><tr><td align="center" class="m-code" style="background:#f2f2f2;border-radius:18px;padding:18px 24px;"><span style="font-family:${FONT};font-size:38px;font-weight:700;letter-spacing:8px;color:#141414;">${code}</span></td></tr></table>`,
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
      headline: "Dein Konto ist bereit.",
      greetName: first,
      preheader: "Dein Konto ist bereit.",
      lead: "Ab jetzt erfasst du deine Arbeitszeit mit einem Tipp: Start, Pause, Ende.",
      ctaLabel: APP_URL ? `${BRAND.name} öffnen` : undefined,
      ctaHref: APP_URL ? `${APP_URL}/app` : undefined,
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
/**
 * Schritt-für-Schritt-Block für Einladungs-Mails (Stefan, 13.12.2026,
 * 19:35 Uhr): drei kleine Karten wie Ausschnitte der App, Nummer links,
 * darunter ein Link zur Anleitung in den Docs.
 */
function mailSteps(steps: { title: string; mock: string; href?: string }[]): string {
  const rows = steps
    .map(
      (st, i) => `<tr><td style="padding:0 0 10px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="m-step" style="background:#f7f7f7;border-radius:16px;"><tr>
<td width="44" valign="top" style="padding:14px 0 14px 14px;"><div style="width:28px;height:28px;border-radius:14px;background:#4b9bf0;color:#ffffff;font-family:${FONT};font-size:14px;font-weight:800;line-height:28px;text-align:center;">${i + 1}</div></td>
<td style="padding:14px 14px 14px 10px;font-family:${FONT};"><div class="m-h" style="font-size:15px;font-weight:700;color:#141414;line-height:1.35;">${esc(st.title)}</div>${st.href ? `<a href="${esc(st.href)}" style="margin-top:8px;display:inline-block;padding:10px 16px;border-radius:999px;background:#4b9bf0;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">${esc(st.mock)}</a>` : `<div style="margin-top:8px;display:inline-block;padding:8px 12px;border-radius:10px;background:#ffffff;font-size:14px;font-weight:700;color:#141414;">${esc(st.mock)}</div>`}</td>
</tr></table></td></tr>`,
    )
    .join("");
  const docs = APP_URL
    ? `<p style="font-family:${FONT};font-size:14px;color:#666666;margin:6px 0 0;">Ausführlich mit Bildern: <a href="${APP_URL}/docs/mit-code-beitreten" class="m-h" style="color:#141414;font-weight:700;">Anleitung in den Docs</a></p>`
    : "";
  return `<p class="m-h" style="font-family:${FONT};font-size:17px;font-weight:800;color:#141414;margin:26px 0 12px;">So geht's</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>${docs}`;
}

export async function sendInviteLinkMail(opts: {
  to: string;
  companyName: string;
  inviterName: string;
  url: string;
  /** Vorname für die Anrede, wenn bekannt. */
  greetName?: string;
  /** Rolle der Einladung (Standard: Mitarbeiter). */
  role?: "worker" | "client" | "admin";
  /** Code der Einladung (lib/invite-code.ts): steht groß in der Mail, das Konto entsteht bei der Eingabe. */
  code?: string | null;
}): Promise<boolean> {
  const admin = opts.role === "admin";
  const code = opts.code && /^\d{6}$/.test(opts.code) ? opts.code : "";
  // Zum Ablesen in zwei Gruppen: „482 917".
  const shown = code ? `${code.slice(0, 3)} ${code.slice(3)}` : "";
  // Der Knopf trägt den Code hinter der Raute mit: Die Seite füllt ihn dann schon aus. Was hinter der Raute
  // steht, schickt der Browser nicht an den Server, es landet also in keinem Protokoll.
  const url = code ? `${opts.url}#code=${code}` : opts.url;
  const days = admin ? 7 : 14;
  const codeBox = code
    ? `<p class="m-h" style="font-family:${FONT};font-size:15px;font-weight:700;color:#141414;margin:22px 0 8px;">Dein Code</p><table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 6px;"><tr><td align="center" class="m-code" style="background:#f2f2f2;border-radius:18px;padding:18px 24px;"><span style="font-family:${FONT};font-size:38px;font-weight:700;letter-spacing:8px;color:#141414;">${code}</span></td></tr></table>`
    : "";
  return sendMail({
    scrubAfterSend: Boolean(code),
    to: opts.to,
    subject: admin ? `Admin-Einladung zu ${opts.companyName}` : `Einladung zu ${opts.companyName}`,
    html: mailLayout({
      headline: admin
        ? `${opts.inviterName} lädt dich als Admin zu ${opts.companyName} ein.`
        : `${opts.inviterName} lädt dich zu ${opts.companyName} ein.`,
      greetName: opts.greetName,
      preheader: `Einladung zu ${opts.companyName} auf ${BRAND.name}.`,
      lead: code
        ? admin
          ? `Als Admin verwaltest du Objekte, Team und Zeiten mit. Tippe auf „Einladung annehmen" und gib dort deinen Code ein. Damit ist dein Konto sofort angelegt, ein Passwort brauchst du nicht. Link und Code gelten ${days} Tage und nur für diese Adresse.`
          : `Tippe auf „Einladung annehmen" und gib dort deinen Code ein. Damit ist dein Konto sofort angelegt, ein Passwort brauchst du nicht. Link und Code gelten ${days} Tage.`
        : admin
          ? `Als Admin verwaltest du Objekte, Team und Zeiten mit. Tippe auf „Einladung annehmen" und melde dich mit genau dieser E-Mail-Adresse an, ein Passwort brauchst du nicht. Der Link gilt 7 Tage und nur für diese Adresse.`
          : `Tippe auf „Einladung annehmen". Du meldest dich mit deiner E-Mail-Adresse an, ein Passwort brauchst du nicht. Der Link gilt 14 Tage.`,
      securityNote: MAIL_SECURITY_NOTE,
      ctaLabel: "Einladung annehmen",
      ctaHref: url,
      extra:
        codeBox +
        mailSteps([
          { title: "Auf „Einladung annehmen“ tippen.", mock: "Einladung annehmen →", href: url },
          code
            ? { title: "Deinen Namen und den Code eingeben. Dein Konto wird dabei gleich angelegt.", mock: `Code: ${shown}` }
            : { title: "Mit dieser E-Mail-Adresse anmelden. Den Code schicken wir dir.", mock: "Code: • • • • • •" },
          { title: "Fertig. Deine Schichten und Aufgaben stehen in der App.", mock: "✓ Willkommen im Team" },
        ]),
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
    subject: `Dein Zugang zu ${opts.companyName}`,
    html: mailLayout({
      headline: "Dein Zugang ist bereit.",
      greetName: first,
      preheader: `${opts.companyName} hat dir einen Zugang zu ${BRAND.name} angelegt.`,
      lead: `${opts.companyName} hat dir einen Zugang zu ${BRAND.name} angelegt. Öffne ${BRAND.name} und melde dich mit dieser E-Mail-Adresse an. Den Anmelde-Code schicken wir dir dann per Mail, ein Passwort brauchst du nicht.`,
      securityNote: MAIL_SECURITY_NOTE,
      ctaLabel: APP_URL ? `${BRAND.name} öffnen` : undefined,
      ctaHref: APP_URL ? `${APP_URL}/login` : undefined,
      extra: mailSteps([
        { title: `${BRAND.name} öffnen und „Anmelden“ wählen.`, mock: "Anmelden" },
        { title: "Diese E-Mail-Adresse eingeben. Den Code schicken wir dir per Mail.", mock: "Code: • • • • • •" },
        { title: `Fertig. Du bist im Team von ${opts.companyName}.`, mock: "✓ Willkommen im Team" },
      ]),
    }),
  });
}
