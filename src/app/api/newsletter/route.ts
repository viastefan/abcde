import { NextResponse } from "next/server";
import { cleanEmail, newsletterAnmelden } from "@/lib/newsletter";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";
import { mailLayout, sendMail } from "@/lib/mail";
import { appBaseUrl, LIVE_APP_URL } from "@/lib/appurl";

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
  const abo = await newsletterAnmelden(email, typeof body.lang === "string" ? body.lang : "de", body.page);
  if (abo) {
    const base = (appBaseUrl() || LIVE_APP_URL).replace(/\/$/, "");
    const q = `id=${abo.id}&t=${abo.token}`;
    await sendMail({
      to: email,
      subject: "Bitte bestätige deine Anmeldung zum Stundello-Newsletter",
      html: mailLayout({
        headline: "Noch ein Klick.",
        preheader: "Bestätige deine Anmeldung zum Stundello-Newsletter.",
        lead: "Du hast dich für den Stundello-Newsletter eingetragen. Bitte bestätige deine Adresse, erst dann schicken wir dir Neuigkeiten.",
        more: ["Wenn du dich nicht eingetragen hast, musst du nichts tun. Ohne Bestätigung bekommst du keine weiteren Mails."],
        ctaLabel: "Anmeldung bestätigen",
        ctaHref: `${base}/api/newsletter/bestaetigen?${q}`,
        securityNote: `Abmelden geht jederzeit: ${base}/api/newsletter/abmelden?${q}`,
      }),
    }).catch(() => false);
  }
  return NextResponse.json({ ok: true });
}
