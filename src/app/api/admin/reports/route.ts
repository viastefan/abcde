import { shiftsAt } from "@/lib/workdata";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { BRAND } from "@/lib/brand";
import { companyMembers, companyOfUser } from "@/lib/company";
import { documentPath } from "@/lib/documents";
import { listInspections } from "@/lib/inspections";
import { mailLayout } from "@/lib/mail";
import { enqueueMail } from "@/lib/mailqueue";
import { clientReportPdf } from "@/lib/pdf";
import { berlinDateStr } from "@/lib/planist";
import { listReports, newReportId, saveReport } from "@/lib/reports";
import { currentUser } from "@/lib/session";
import { listJson, putJson } from "@/lib/store";
import { CONDITION_LABELS, type ClientReport, type CompanyDocument, type Shift } from "@/lib/types";

const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;

async function adminCompany() {
  const user = await currentUser();
  if (!user) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  if (user.role !== "lead") return { error: NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 }) };
  const me = await findUser(user.email);
  const company = me ? await companyOfUser(me) : null;
  if (!company) return { error: NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 404 }) };
  return { user, me, company };
}

function cleanDate(value: unknown): string | undefined {
  const s = String(value || "");
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined;
}

function dateLabel(key: string): string {
  return new Date(`${key}T12:00:00`).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Versand-Protokoll: wann ging welcher Bericht an wen (aus den Daten). */
export async function GET() {
  const ctx = await adminCompany();
  if ("error" in ctx) return ctx.error;
  const reports = await listReports(ctx.company.id);
  return NextResponse.json({ reports });
}

/**
 * Kunden-Bericht erzeugen + an den Auftraggeber bringen:
 * PDF aus Zeiten/Rundgang/Abnahmen des Objekts → als Dokument für den
 * Kunden-Login abgelegt (Sichtbarkeit „clients") → per Mail-Queue an
 * die Kunden-Mail des Objekts (mit PDF-Anhang). Ohne RESEND_API_KEY
 * bleibt die Mail ehrlich „queued" (vorgemerkt) — kein Fake-Versand.
 */
export async function POST(req: Request) {
  const ctx = await adminCompany();
  if ("error" in ctx) return ctx.error;
  const { user, company } = ctx;
  const body = await req.json().catch(() => ({}));
  const site = (company.sites || []).find((s) => s.id === String(body.siteId || ""));
  if (!site) return NextResponse.json({ error: "Objekt nicht gefunden." }, { status: 404 });
  const clientEmail = (site.clientEmail || "").trim();
  if (!clientEmail) {
    return NextResponse.json(
      { error: "Am Objekt ist keine Kunden-Mail hinterlegt." },
      { status: 400 },
    );
  }
  const now = new Date();
  const from = cleanDate(body.from) || `${berlinDateStr(now).slice(0, 7)}-01`;
  const to = cleanDate(body.to) || berlinDateStr(now);
  if (to < from) return NextResponse.json({ error: "Bitte wähle einen gültigen Zeitraum." }, { status: 400 });

  // Zeiten: Schichten aller Mitglieder, deren Start-Label das Objekt ist.
  const memberUsers = await companyMembers(company.id);
  const people = [
    ...(ctx.me ? [{ name: ctx.me.name, email: ctx.me.email }] : []),
    ...memberUsers
      .filter((m) => m.email.toLowerCase() !== ctx.me?.email.toLowerCase())
      .map((m) => ({ name: m.name, email: m.email })),
  ];
  const rows: { memberName: string; shift: Shift }[] = [];
  for (const person of people) {
    const shifts = await shiftsAt(ctx.company.id, person.email);
    for (const s of shifts) {
      if (s.label !== site.name) continue;
      const day = berlinDateStr(s.startAt);
      if (day < from || day > to) continue;
      rows.push({ memberName: person.name, shift: s });
    }
  }
  rows.sort((a, b) => a.shift.startAt.localeCompare(b.shift.startAt));

  const inspections = (await listInspections(company.id))
    .filter((i) => i.site === site.name)
    .filter((i) => {
      const day = berlinDateStr(i.at);
      return day >= from && day <= to;
    })
    .map((i) => ({
      at: i.at,
      byName: i.byName,
      byRole: i.byRole,
      note: i.note,
      areas: (i.areas || []).map((a) => ({
        label: a.label,
        level: a.condition ? CONDITION_LABELS[a.condition] || a.condition : a.done ? "Erledigt" : "Offen",
      })),
    }));

  const pdf = await clientReportPdf({
    companyName: company.name,
    siteName: site.name,
    siteAddress: site.address,
    fromLabel: dateLabel(from),
    toLabel: dateLabel(to),
    rows,
    inspections,
  });
  const pdfBase64 = pdf.toString("base64");

  // Ablage für den Kunden-Login: Dokument mit Sichtbarkeit „clients".
  const documentId = randomUUID();
  const doc: CompanyDocument = {
    id: documentId,
    companyId: company.id,
    title: `Bericht ${site.name} · ${dateLabel(from)} – ${dateLabel(to)}`,
    fileName: `bericht-${site.name.replace(/\s+/g, "-").toLowerCase()}.pdf`,
    fileUrl: `data:application/pdf;base64,${pdfBase64}`,
    contentType: "application/pdf",
    sizeBytes: pdf.length,
    siteId: site.id,
    siteName: site.name,
    visibility: "clients",
    uploadedBy: user.email,
    uploadedByName: user.name,
    createdAt: new Date().toISOString(),
  };
  await putJson(documentPath(company.id, documentId), doc);

  // Demo-Firma: kein echter Versand nach außen.
  const sent = company.demo
    ? false
    : await enqueueMail({
    to: clientEmail,
    replyTo: null,
    subject: `Bericht ${site.name}, ${dateLabel(from)} bis ${dateLabel(to)}`,
    // Kunden-Bericht im Stundello-Layout wie alle anderen Mails (vorher
    // nacktes HTML ohne Marken-Rahmen). Alle Werte laufen durch esc()
    // im Layout — keine ungesicherten Firmen-/Objektnamen im HTML.
    html: mailLayout({
      headline: `Ihr Bericht für ${site.name}.`,
      preheader: `Bericht für ${site.name}, ${dateLabel(from)} bis ${dateLabel(to)}, als PDF im Anhang.`,
      lead: `Guten Tag, im Anhang finden Sie den Bericht für ${site.name} vom ${dateLabel(from)} bis ${dateLabel(to)}: Einsatzzeiten, Rundgänge und Kontrollen.`,
      more: [`Sie finden ihn auch in Ihrem ${BRAND.name}-Zugang unter „Dokumente".`],
      signoff: company.name,
    }),
    attachments: [{ filename: doc.fileName, contentBase64: pdfBase64 }],
  });

  const report: ClientReport = {
    id: newReportId(),
    companyId: company.id,
    siteId: site.id,
    siteName: site.name,
    clientEmail,
    from,
    to,
    createdAt: new Date().toISOString(),
    createdByName: user.name,
    mailStatus: sent ? "sent" : "queued",
    shiftCount: rows.length,
    documentId,
  };
  await saveReport(report);
  return NextResponse.json({ report }, { status: 201 });
}
