import { NextResponse } from "next/server";
import { classifyContact, isWebsiteChatTopic, saveWebsiteLead } from "@/lib/leads";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";
import { mailLayout, sendMail } from "@/lib/mail";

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
  const { topic, name, page, source } = body as Record<string, unknown>;
  const cleanName = typeof name === "string" ? name.trim().slice(0, 80) : "";
  const contact = classifyContact((body as Record<string, unknown>).contact);
  if (!isWebsiteChatTopic(topic) || !cleanName || !contact) {
    return NextResponse.json(
      { error: "Bitte Anliegen, Name und eine gültige E-Mail oder Telefonnummer angeben." },
      { status: 400 },
    );
  }
  const lead = await saveWebsiteLead({
    topic,
    name: cleanName,
    contact: contact.contact,
    contactKind: contact.kind,
    page,
    source,
  });
  // Erstgespräch (Stefan, 13.12.2026): Die Anfrage geht zusätzlich per
  // Mail an das Team, wenn SCHIFTA_LEADS_TO gesetzt ist. Ohne Adresse
  // bleibt sie gespeichert (Auswertung über listWebsiteLeads).
  const to = (process.env.SCHIFTA_LEADS_TO || "").trim();
  if (to) {
    await sendMail({
      to,
      subject: `${lead.topicLabel}: ${lead.name}`,
      html: mailLayout({
        headline: lead.topicLabel,
        lead: `${lead.name} möchte: ${lead.topicLabel}.`,
        more: [`Kontakt: ${lead.contact}`, `Seite: ${lead.page || "—"}`],
      }),
    }).catch(() => false);
  }
  return NextResponse.json({ ok: true });
}
