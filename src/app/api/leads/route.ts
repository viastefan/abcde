import { appBaseUrl } from "@/lib/appurl";
import { NextResponse } from "next/server";
import { classifyContact, isWebsiteChatTopic, listWebsiteLeads, saveWebsiteLead } from "@/lib/leads";
import { currentUser } from "@/lib/session";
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
  const { topic, name, page, source, booking } = body as Record<string, unknown>;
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
    booking,
  });
  const b = lead.booking;
  const slotText = b?.slot
    ? new Date(b.slot).toLocaleString("de-DE", { timeZone: "Europe/Berlin", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) + " Uhr"
    : "";
  const NEED_DE: Record<string, string> = { planung: "Schichtplanung", zeiten: "Zeiterfassung", kontrollen: "Kontrollen & Aufgaben", lohn: "Lohn & Export", wechsel: "Wechsel von anderem Tool", ki: "KI & Automatik" };
  // Erstgespräch (Stefan, 13.12.2026): Die Anfrage geht zusätzlich per
  // Mail an das Team, wenn SCHIFTA_LEADS_TO gesetzt ist. Ohne Adresse
  // bleibt sie gespeichert (Auswertung über listWebsiteLeads).
  const to = (process.env.SCHIFTA_LEADS_TO || "").trim();
  if (to) {
    await sendMail({
      to,
      replyTo: lead.contactKind === "email" ? lead.contact : undefined,
      subject: `${lead.topicLabel}: ${lead.name}`,
      html: mailLayout({
        headline: lead.topicLabel,
        lead: `${lead.name} möchte: ${lead.topicLabel}.`,
        more: [
          `Kontakt: ${lead.contact}`,
          ...(slotText ? [`Wunschtermin: ${slotText}`] : []),
          ...(b?.company ? [`Firma: ${b.company}`] : []),
          ...(b?.team ? [`Teamgröße: ${b.team}`] : []),
          ...(b?.needs?.length ? [`Anliegen: ${b.needs.map((n) => NEED_DE[n] || n).join(", ")}`] : []),
          ...(b?.note ? [`Nachricht: ${b.note}`] : []),
          `Seite: ${lead.page || "—"}`,
        ],
      }),
    }).catch(() => false);
  }
  // Bestätigung an den Interessenten (Paket 5, 13.12.2026): Wer eine
  // E-Mail-Adresse hinterlässt, bekommt sofort eine kurze Bestätigung —
  // die Anfrage landet nie im Nichts. Ohne Mail-Dienst (Resend) wird
  // nichts vorgetäuscht: sendMail meldet dann nur false.
  if (lead.contactKind === "email") {
    await sendMail({
      to: lead.contact,
      subject: `Deine Anfrage bei Stundello: ${lead.topicLabel}`,
      html: mailLayout({
        headline: "Danke — wir melden uns.",
        // Bewusst ohne den eingegebenen Namen: Die Bestätigung geht an eine
        // frei eingetippte Adresse — kein Freitext von außen in der Mail.
        lead: slotText
          ? `Dein Wunschtermin: ${slotText}, 20 Minuten per Video oder Telefon. Wir bestätigen ihn dir persönlich, meist am selben Werktag. Passt er nicht, schlagen wir dir einen anderen vor.`
          : `Wir haben deine Anfrage „${lead.topicLabel}" bekommen. Stefan oder Ramon melden sich persönlich bei dir, meist am selben Werktag.`,
        ctaLabel: "Schon mal kostenlos starten",
        ctaHref: `${appBaseUrl()}/register?von=bestaetigung`,
      }),
    }).catch(() => false);
  }
  return NextResponse.json({ ok: true });
}

/**
 * Leads ansehen (nur Stundello-Team): erlaubt sind genau die Adressen aus
 * SCHIFTA_LEADS_TO (Komma-Liste). Ohne Variable sieht niemand die Leads
 * über die API — Prüfung serverseitig, nie aus dem Client.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const team = (process.env.SCHIFTA_LEADS_TO || "")
    .split(",")
    .map((m) => m.trim().toLowerCase())
    .filter(Boolean);
  if (!team.includes(user.email.toLowerCase())) {
    return NextResponse.json({ error: "Kein Zugriff." }, { status: 403 });
  }
  return NextResponse.json({ leads: await listWebsiteLeads(500) });
}
