import { logged, von } from "@/lib/logged";
import { NextResponse } from "next/server";
import { mailLayout, sendMail } from "@/lib/mail";
import { invoicePdf } from "@/lib/pdf";
import { currentUser } from "@/lib/session";
import { listJson, putJson } from "@/lib/store";
import { formatEuro, type Invoice } from "@/lib/types";

const invoicePath = (email: string, id: string) =>
  `tmax/invoices/${encodeURIComponent(email.toLowerCase())}/${id}.json`;
const invoicePrefix = (email: string) => `tmax/invoices/${encodeURIComponent(email.toLowerCase())}/`;

/** Rechnung als PDF-Anhang per Mail versenden. */
async function runPost(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const to = String(body.to || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return NextResponse.json({ error: "Gültige Empfänger-Adresse wird gebraucht." }, { status: 400 });
  }
  const invoices = await listJson<Invoice>(invoicePrefix(user.email));
  const invoice = invoices.find((i) => i.id === id);
  if (!invoice) return NextResponse.json({ error: "Rechnung nicht gefunden." }, { status: 404 });

  const pdf = await invoicePdf(invoice, user.name);
  const sent = await sendMail({
    to,
    replyTo: null,
    subject: `Rechnung ${invoice.number}, ${formatEuro(invoice.totalGross)}`,
    html: mailLayout({
      headline: `Rechnung ${invoice.number}`,
      preheader: `Rechnung über ${formatEuro(invoice.totalGross)} — als PDF im Anhang.`,
      // Klartext-Lead: mailLayout escaped selbst (vorher doppelt escaped).
      lead: `Im Anhang finden Sie die Rechnung über ${formatEuro(invoice.totalGross)} für den Zeitraum ${new Date(
        invoice.periodFrom,
      ).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" })} bis ${new Date(invoice.periodTo).toLocaleDateString("de-DE", {
        timeZone: "Europe/Berlin",
      })}.`,
      signoff: user.name,
    }),
    attachments: [{ filename: `${invoice.number}.pdf`, contentBase64: pdf.toString("base64") }],
  });
  if (!sent) {
    return NextResponse.json(
      { error: "Die Mail konnte gerade nicht gesendet werden. Bitte versuche es später noch einmal." },
      { status: 503 },
    );
  }
  invoice.sentAt = new Date().toISOString();
  invoice.sentTo = to;
  if (invoice.status === "draft") invoice.status = "open";
  await putJson(invoicePath(user.email, invoice.id), invoice);
  return NextResponse.json({ invoice });
}

export const POST = logged("rechnung", runPost, (b) => `Rechnung verschickt${von(b.to, b.email)}`);
