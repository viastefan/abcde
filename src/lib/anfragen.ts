/**
 * Anfragen und Support an einer Stelle (Stefan, 28.12.2026: „kunden nachrichten automatisieren, dann mir am Handy Push").
 *  1. Anfrage von der Website (lib/leads.ts) oder Meldung aus der App (lib/wuensche.ts, art „problem").
 *  2. Automatisch: Bestätigung an die Person, Mail an KONTAKT_MAIL, Push ans Team (lib/team.ts).
 *  3. Das Team liest unter /anfragen, bekommt einen fertigen Antworttext und schickt ihn selbst ab. Nie automatisch.
 * Im Push stehen nie Name, Kontakt oder Wortlaut: er liegt offen auf dem Sperrbildschirm.
 */
import { notifyUser } from "./notify";
import { appBaseUrl } from "./appurl";
import { KONTAKT_MAIL } from "./kontakt";
import { answerLead, listWebsiteLeads, setLeadDone, type WebsiteChatTopic, type WebsiteLead } from "./leads";
import { mailLayout, sendMail } from "./mail";
import { pushToUser } from "./push";
import { rateLimitOk } from "./ratelimit";
import { getJson } from "./store";
import { teamEmails } from "./team";
import { alleWuensche, problemAntwort, wunschStand } from "./wuensche";

const HOUR = 3600_000;
export type MailLang = "de" | "en" | "pl" | "ru";
export const mailLang = (v: unknown): MailLang => (v === "en" || v === "pl" || v === "ru" ? v : "de");

/** Höchstens so viele automatische Mails am Tag aus offenen Formularen. Der Gratis-Tarif bei Resend hat 100, der Rest gehört den Anmelde-Codes. */
const AUTO_MAILS_AM_TAG = 40;
export const autoMailFrei = () => rateLimitOk("anfrage-mails", AUTO_MAILS_AM_TAG, 24 * HOUR);

/** Push an alle Geräte des Teams. `tag` ist je Anfrage eigen, damit keine die andere vom Bildschirm schiebt. */
export async function pushAnsTeam(art: "anfrage" | "support", id: string, thema?: string): Promise<number> {
  if (!(await rateLimitOk("anfrage-push", 30, HOUR))) return 0;
  let n = 0;
  for (const userEmail of teamEmails()) {
    n += await pushToUser({
      userEmail, kind: "team.request", url: `/anfragen?id=${id}`, tag: `anfrage-${id}`, ttl: 3 * 24 * 3600,
      title: art === "support" ? "Jemand braucht Hilfe" : "Neue Anfrage",
      body: thema || (art === "support" ? "Meldung aus der App" : "Über die Website"),
    }).catch((e) => { console.error("[anfragen] push", (e as Error)?.message); return 0; });
  }
  return n;
}

type Text = { betreff: string; kopf: string; text: string; termin: string; taste: string; gruss: string; start: string };
const BESTAETIGUNG: Record<MailLang, Text> = {
  de: { betreff: "Deine Nachricht ist da", kopf: "Danke, wir melden uns.", text: "Deine Nachricht ist bei uns angekommen. Stefan oder Ramon antworten dir persönlich, meist am selben Werktag. Dir fällt noch etwas ein? Antworte einfach auf diese Mail.", termin: "Dein Wunschtermin: {t}. Wir bestätigen ihn dir persönlich.", taste: "Häufige Fragen", gruss: "Viele Grüße", start: "Kostenlos starten" },
  en: { betreff: "We got your message", kopf: "Thanks, we'll get back to you.", text: "Your message has reached us. Stefan or Ramon will reply to you personally, usually the same working day. Anything to add? Just reply to this email.", termin: "Your preferred time: {t}. We will confirm it personally.", taste: "Common questions", gruss: "Best regards", start: "Start for free" },
  pl: { betreff: "Mamy Twoją wiadomość", kopf: "Dziękujemy, odezwiemy się.", text: "Twoja wiadomość do nas dotarła. Stefan lub Ramon odpowiedzą osobiście, zwykle tego samego dnia roboczego. Chcesz coś dodać? Po prostu odpowiedz na tę wiadomość.", termin: "Wybrany termin: {t}. Potwierdzimy go osobiście.", taste: "Częste pytania", gruss: "Pozdrawiamy", start: "Zacznij za darmo" },
  ru: { betreff: "Мы получили твоё сообщение", kopf: "Спасибо, мы ответим.", text: "Твоё сообщение у нас. Стефан или Рамон ответят лично, обычно в тот же рабочий день. Хочешь что-то добавить? Просто ответь на это письмо.", termin: "Выбранное время: {t}. Мы подтвердим его лично.", taste: "Частые вопросы", gruss: "С уважением", start: "Начать бесплатно" },
};
const LOCALE: Record<MailLang, string> = { de: "de-DE", en: "en-GB", pl: "pl-PL", ru: "ru-RU" };

export const terminText = (slot: string, lang: MailLang = "de") =>
  new Date(slot).toLocaleString(LOCALE[lang], { timeZone: "Europe/Berlin", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) + (lang === "de" ? " Uhr" : "");

/** Sofort-Antwort an die Person. Ohne ihren Namen und ihren Text: die Adresse ist frei eingetippt, unsere Mail soll nie fremde Worte tragen. */
export async function bestaetigen(to: string, o: { lang?: MailLang; slot?: string; testen?: boolean; ausDemo?: boolean } = {}): Promise<boolean> {
  // Je Adresse höchstens zwei am Tag, sonst ließe sich darüber ein fremdes Postfach füllen.
  if (!(await rateLimitOk(`anfrage-an:${to.toLowerCase()}`, 2, 24 * HOUR)) || !(await autoMailFrei())) return false;
  const lang = o.lang || "de", x = BESTAETIGUNG[lang];
  return sendMail({
    to, allowInDemo: o.ausDemo, subject: x.betreff,
    html: mailLayout({
      headline: x.kopf, preheader: x.betreff, greet: x.gruss,
      lead: x.text, more: o.slot ? [x.termin.replace("{t}", terminText(o.slot, lang))] : [],
      ctaLabel: o.testen ? x.start : x.taste,
      ctaHref: `${appBaseUrl()}${o.testen ? "/register?von=bestaetigung" : "/faq"}`,
    }),
  }).catch(() => false);
}

/* ── Die Liste fürs Team ── */

/** neu: niemand hat geantwortet. beantwortet: Antwort ist raus. erledigt: vom Team abgehakt. */
export type AnfrageStand = "neu" | "beantwortet" | "erledigt";
export type Anfrage = {
  id: string; art: "anfrage" | "support"; quelle: "website" | "app"; thema: string; name: string;
  kontakt: string; kontaktArt: "email" | "phone"; text: string;
  /** Was sonst noch bekannt ist, als Zeilen „Wort, Wert". */
  angaben: [string, string][];
  createdAt: string; antworten: { text: string; at: string }[]; stand: AnfrageStand; vorschlag: string;
};

const vorname = (n: string) => n.trim().split(/\s+/)[0] || "";
/** Fertig zum Abschicken, wo es ohne Nachdenken geht. Sonst steht „[Deine Antwort]" drin, und „Senden" bleibt bis dahin aus. */
const HILFT: Record<WebsiteChatTopic, string> = {
  "app-testen": `schön, dass du Stundello testen willst. Du kannst sofort kostenlos starten: ${appBaseUrl()}/register\n\nWenn du magst, richten wir dein erstes Objekt zusammen ein. Wann passt es dir?`,
  frage: "danke für deine Frage.\n\n[Deine Antwort]\n",
  "team-firma": "danke für deine Nachricht.\n\n[Deine Antwort]\n",
  erstgespraech: "gern sprechen wir. Es dauert etwa 20 Minuten, per Telefon oder Video.\n\nWann passt es dir diese Woche?",
  "wechsel-check": "gern prüfen wir deinen Wechsel. Schick mir kurz, womit ihr heute plant und wie viele Leute im Einsatz sind, am besten mit einem Export oder Foto des Plans.",
  support: "danke für deine Meldung, ich schaue es mir an.\n\n",
};
const brief = (name: string, mitte: string) => `Hallo ${vorname(name) || "zusammen"},\n\n${mitte.replace(/\n+$/, "\n")}\nViele Grüße\nStefan von Stundello`.replace(/([^\n])\nViele/, "$1\n\nViele");

/** Nach einer ersten Antwort gibt es keinen fertigen Text mehr, der sicher passt. */
const NOCHMAL = "[Deine Antwort]\n";
const INTERESSE: Record<string, string> = { planung: "Schichten planen", zeiten: "Zeiten erfassen", kontrollen: "Kontrollen und Aufgaben", lohn: "Lohn und Export", wechsel: "Wechsel", ki: "Planen mit KI" };
const SPRACHE: Record<string, string> = { en: "Englisch", pl: "Polnisch", ru: "Russisch" };
/** Kennzeichen einer Meldung, mit der jemand auf eine Antwort von uns antwortet (api/problems). */
export const ANTWORT_AUS_APP = "Antwort auf deine Nachricht";
/** Die lange Kennung des Browsers in einem Wort. Ganz steht sie in der Mail ans Postfach. */
const geraet = (v: string) => (v.startsWith("Mozilla/") ? [["iPhone", "iPhone"], ["iPad", "iPad"], ["Android", "Android"], ["Mac OS", "Mac"], ["Windows", "Windows"]].find(([k]) => v.includes(k))?.[1] || v : v);
const zeilen = (z: [string, string | undefined][]) => z.filter((x): x is [string, string] => Boolean(x[1]));

function ausLead(l: WebsiteLead): Anfrage {
  const b = l.booking, slot = b?.slot, antworten = l.answers || (l.answer ? [l.answer] : []);
  return {
    id: l.id, art: l.topic === "support" ? "support" : "anfrage", quelle: "website", thema: l.topicLabel, name: l.name,
    kontakt: l.contact, kontaktArt: l.contactKind, text: b?.note || "",
    angaben: zeilen([["Wunschtermin", slot && terminText(slot)], ["Firma", b?.company], ["Mitarbeiter", b?.team?.replace("-", " bis ").replace("50+", "über 50")], ["Interesse", b?.needs?.map((n) => INTERESSE[n] || n).join(", ")], ["Sprache", l.lang && SPRACHE[l.lang]]]),
    // Bis 28.12.2026 hakte jede Antwort die Anfrage gleich ab, im selben Augenblick.
    createdAt: l.createdAt, antworten, stand: l.doneAt && l.doneAt !== l.answer?.at ? "erledigt" : antworten.length ? "beantwortet" : "neu",
    vorschlag: brief(l.name, antworten.length ? NOCHMAL : slot ? `der Termin am ${terminText(slot)} passt. Ich melde mich dann bei dir.` : HILFT[l.topic]),
  };
}

export async function listeAnfragen(): Promise<Anfrage[]> {
  const [leads, wishes] = await Promise.all([listWebsiteLeads(300), alleWuensche()]);
  const support = wishes.filter((w) => w.art === "problem").map((w): Anfrage => {
    const antworten = w.teamAntworten || (w.teamAntwort ? [w.teamAntwort] : []), antwortet = w.technik === ANTWORT_AUS_APP;
    return {
      id: w.id, art: "support", quelle: "app", thema: antwortet ? "Antwort aus der App" : "Meldung aus der App", name: w.name, kontakt: w.email, kontaktArt: "email", text: w.text,
      angaben: (w.technik || "").split("\n").map((z) => z.split(/: (.*)/s)).filter((z) => z[1]).map((z): [string, string] => [z[0], z[0] === "Gerät" ? geraet(z[1]) : z[1]]),
      createdAt: w.createdAt, antworten, stand: w.status === "live" || w.status === "abgelehnt" ? "erledigt" : antworten.length ? "beantwortet" : "neu",
      vorschlag: brief(w.name, antworten.length || antwortet ? NOCHMAL : HILFT.support),
    };
  });
  return [...leads.map(ausLead), ...support].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 300);
}

const finde = async (id: string) => (await listeAnfragen()).find((a) => a.id === id) || null;

/** Kopf jeder persönlichen Antwort. Nie in automatischen Mails: dort schreibt Stundello, nicht Stefan. */
const SCHREIBT: Record<MailLang, { name: string; satz: string }> = {
  de: { name: "Stefan von Stundello", satz: "Stefan von Stundello schreibt mit dir" },
  en: { name: "Stefan from Stundello", satz: "Stefan from Stundello is writing to you" },
  pl: { name: "Stefan ze Stundello", satz: "Pisze do Ciebie Stefan ze Stundello" },
  ru: { name: "Stefan, Stundello", satz: "Тебе пишет Стефан из Stundello" },
};

/** Antwort des Teams, erst nach dem Tippen auf „Senden". Geht als Mail von info@ raus, in der App zusätzlich als Nachricht. */
export async function antworten(id: string, text: string): Promise<{ ok: false } | { ok: true; raus: boolean }> {
  const a = await finde(id);
  if (!a || a.kontaktArt !== "email") return { ok: false };
  const x = SCHREIBT[mailLang((await getJson<WebsiteLead>(`tmax/leads/${id}.json`))?.lang)];
  const raus = await sendMail({
    to: a.kontakt, from: KONTAKT_MAIL, fromName: x.name, replyTo: KONTAKT_MAIL, subject: a.art === "support" ? "Zu deiner Meldung bei Stundello" : "Deine Anfrage bei Stundello",
    html: mailLayout({ headline: x.satz, foto: `${appBaseUrl()}/brand/mail-stefan.png`, preheader: text.split("\n").filter(Boolean)[1] || x.satz, brief: text }),
  });
  const wish = (await alleWuensche()).find((w) => w.id === id);
  if (wish) {
    await problemAntwort(wish, text);
    await notifyUser({ userEmail: wish.email, companyId: wish.companyId, kind: "team.reply", title: SCHREIBT.de.satz, body: text }).catch(() => undefined);
  } else await answerLead(id, text);
  return { ok: true, raus };
}

export async function erledigt(id: string, fertig: boolean): Promise<boolean> {
  if (await getJson(`tmax/leads/${id}.json`)) return setLeadDone(id, fertig);
  const wish = (await alleWuensche()).find((w) => w.id === id && w.art === "problem");
  return wish ? wunschStand(wish, fertig ? "live" : "in_arbeit") : false;
}
