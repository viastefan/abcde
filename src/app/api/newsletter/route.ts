import { NextResponse } from "next/server";
import { cleanEmail, newsletterAnmelden } from "@/lib/newsletter";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";
import { mailLayout, sendMail } from "@/lib/mail";
import { appBaseUrl, LIVE_APP_URL } from "@/lib/appurl";

/** Die Bestätigungs-Mail in der Sprache, in der sich jemand anmeldet. */
const MAIL: Record<string, { betreff: string; kopf: string; vorschau: string; text: string; mehr: string; taste: string; gruss: string; ab: string }> = {
  de: { betreff: "Bitte bestätige deine Anmeldung zum Stundello-Newsletter", kopf: "Noch ein Klick.", vorschau: "Bestätige deine Anmeldung zum Stundello-Newsletter.", text: "Du hast dich für den Stundello-Newsletter eingetragen. Bitte bestätige deine Adresse, erst dann schicken wir dir Neuigkeiten.", mehr: "Wenn du dich nicht eingetragen hast, musst du nichts tun. Ohne Bestätigung bekommst du keine weiteren Mails.", taste: "Anmeldung bestätigen", gruss: "Viele Grüße", ab: "Abmelden geht jederzeit:" },
  en: { betreff: "Please confirm your subscription to the Stundello newsletter", kopf: "One more click.", vorschau: "Confirm your subscription to the Stundello newsletter.", text: "You signed up for the Stundello newsletter. Please confirm your address, only then will we send you news.", mehr: "If you did not sign up, you don't have to do anything. Without confirmation you will not get any further emails.", taste: "Confirm subscription", gruss: "Best regards", ab: "You can unsubscribe at any time:" },
  pl: { betreff: "Potwierdź zapis do newslettera Stundello", kopf: "Jeszcze jedno kliknięcie.", vorschau: "Potwierdź zapis do newslettera Stundello.", text: "Zapisano Twój adres do newslettera Stundello. Potwierdź go, dopiero wtedy wyślemy Ci nowości.", mehr: "Jeśli to nie Ty, nie musisz nic robić. Bez potwierdzenia nie dostaniesz kolejnych wiadomości.", taste: "Potwierdź zapis", gruss: "Pozdrawiamy", ab: "Wypisać się można w każdej chwili:" },
  ru: { betreff: "Подтверди подписку на рассылку Stundello", kopf: "Ещё один клик.", vorschau: "Подтверди подписку на рассылку Stundello.", text: "Твой адрес указали для рассылки Stundello. Подтверди его, только после этого мы будем присылать новости.", mehr: "Если это не ты, ничего делать не нужно. Без подтверждения писем больше не будет.", taste: "Подтвердить подписку", gruss: "С уважением", ab: "Отписаться можно в любой момент:" },
};

/**
 * Newsletter-Anmeldung (öffentlich). Gespeichert wird erst „offen“, gültig wird sie mit dem Klick in der
 * Bestätigungs-Mail. Die Antwort ist immer gleich, damit niemand ablesen kann, ob eine Adresse schon angemeldet ist.
 */
export async function POST(req: Request) {
  if (!(await rateLimitOk(`newsletter:${clientIp(req)}`, 6, 10 * 60 * 1000))) {
    return NextResponse.json({ error: "Zu viele Versuche. Bitte in ein paar Minuten noch einmal versuchen." }, { status: 429 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const email = cleanEmail(body.email);
  if (!email || body.zustimmung !== true) {
    return NextResponse.json({ error: "Bitte eine gültige E-Mail-Adresse angeben und der Zusendung zustimmen." }, { status: 400 });
  }
  // Je Adresse höchstens zwei Mails am Tag, sonst ließe sich darüber ein fremdes Postfach füllen. Vor dem Speichern, damit der Link aus der letzten Mail gültig bleibt.
  const frei = await rateLimitOk(`newsletter-an:${email}`, 2, 24 * 60 * 60 * 1000);
  const abo = frei ? await newsletterAnmelden(email, typeof body.lang === "string" ? body.lang : "de", body.page) : null;
  if (abo) {
    const base = (appBaseUrl() || LIVE_APP_URL).replace(/\/$/, "");
    const q = `id=${abo.id}&t=${abo.token}`, x = MAIL[abo.lang] ?? MAIL.de;
    await sendMail({
      to: email,
      allowInDemo: true, // Wer erst die Demo öffnet und sich dann anmeldet, braucht diese Mail genauso.
      subject: x.betreff,
      html: mailLayout({
        headline: x.kopf,
        preheader: x.vorschau,
        greet: x.gruss,
        lead: x.text,
        more: [x.mehr],
        ctaLabel: x.taste,
        ctaHref: `${base}/api/newsletter/bestaetigen?${q}`,
        securityNote: `${x.ab} ${base}/api/newsletter/abmelden?${q}`,
      }),
    }).catch(() => false);
  }
  return NextResponse.json({ ok: true });
}
