import { appBaseUrl } from "@/lib/appurl";
import { after, NextResponse } from "next/server";
import { classifyContact, isWebsiteChatTopic, listWebsiteLeads, saveWebsiteLead, type WebsiteLead } from "@/lib/leads";
import { currentUser } from "@/lib/session";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";
import { autoMailFrei, bestaetigen, mailLang, pushAnsTeam, terminText } from "@/lib/anfragen";
import { KONTAKT_MAIL } from "@/lib/kontakt";
import { mailLayout, sendMail } from "@/lib/mail";
import { istTeam } from "@/lib/team";

const NEED_DE: Record<string, string> = { planung: "Schichtplanung", zeiten: "Zeiterfassung", kontrollen: "Kontrollen & Aufgaben", lohn: "Lohn & Export", wechsel: "Wechsel von anderem Tool", ki: "KI & Automatik" };

/** Kopie der Anfrage ins Postfach. „Antworten" im Mailprogramm geht direkt an die Person. */
function teamMail(lead: WebsiteLead): Promise<boolean> {
  const b = lead.booking;
  return sendMail({
    to: KONTAKT_MAIL,
    allowInDemo: true,
    ...(lead.contactKind === "email" ? { replyTo: lead.contact } : {}),
    subject: `${lead.topicLabel}: ${lead.name}`,
    html: mailLayout({
      headline: lead.topicLabel,
      lead: `${lead.name} hat geschrieben.`,
      more: [
        ...(b?.note ? [b.note] : []),
        `Kontakt: ${lead.contact}`,
        ...(b?.slot ? [`Wunschtermin: ${terminText(b.slot)}`] : []),
        ...(b?.company ? [`Firma: ${b.company}`] : []),
        ...(b?.team ? [`Teamgröße: ${b.team}`] : []),
        ...(b?.needs?.length ? [`Anliegen: ${b.needs.map((n) => NEED_DE[n] || n).join(", ")}`] : []),
        `Seite: ${lead.page || "unbekannt"}`,
      ],
      ctaLabel: "Ansehen und antworten",
      ctaHref: `${appBaseUrl()}/anfragen?id=${lead.id}`,
    }),
  });
}

/**
 * Lead aus dem Website-Chat entgegennehmen (öffentlich, ohne Konto).
 * Gleiches Schutzmuster wie die Registrierung: Rate-Limit je IP,
 * strenge Bereinigung, ehrliche Fehlertexte. Gespeichert wird über
 * lib/leads.ts in der Speicher-Schicht — mit Quellen-Vermerk
 * „website-chat" und der bereinigten Besucher-Herkunft.
 */
export async function POST(req: Request) {
  if (!(await rateLimitOk(`website-lead:${clientIp(req)}`, 10, 10 * 60 * 1000))) {
    return NextResponse.json(
      { error: "Zu viele Versuche. Bitte in ein paar Minuten noch einmal versuchen." },
      { status: 429 },
    );
  }
  const body = await req.json().catch(() => ({}));
  const { topic, name, page, source, booking } = body as Record<string, unknown>;
  const cleanName = typeof name === "string" ? name.trim().slice(0, 80) : "";
  const contact = classifyContact((body as Record<string, unknown>).contact);
  if (!isWebsiteChatTopic(topic) || !cleanName || !contact) {
    return NextResponse.json(
      { error: "Bitte Anliegen, Name und eine gültige E-Mail oder Telefonnummer angeben." },
      { status: 400 },
    );
  }
  const lang = mailLang((body as Record<string, unknown>).lang);
  const lead = await saveWebsiteLead({
    topic,
    name: cleanName,
    contact: contact.contact,
    contactKind: contact.kind,
    page,
    source,
    booking,
    lang,
  });
  // Gespeichert ist sie. Alles Weitere läuft nach der Antwort, damit niemand auf den Mail-Dienst wartet.
  after(async () => {
    await pushAnsTeam(lead.topic === "support" ? "support" : "anfrage", lead.id, lead.topicLabel);
    // Aus einer Demo-Sitzung erlaubt: Wer erst ausprobiert und dann schreibt, ist der beste Fall. Bremsen stehen in lib/anfragen.ts.
    if (lead.contactKind === "email") await bestaetigen(lead.contact, { lang, slot: lead.booking?.slot, testen: lead.topic === "app-testen", ausDemo: true });
    if (await autoMailFrei()) await teamMail(lead).catch(() => false);
  });
  return NextResponse.json({ ok: true });
}

/**
 * Leads ansehen (nur Stundello-Team, lib/team.ts). Prüfung serverseitig, nie aus dem Client.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (!istTeam(user.email)) {
    return NextResponse.json({ error: "Kein Zugriff." }, { status: 403 });
  }
  return NextResponse.json({ leads: await listWebsiteLeads(500) });
}
