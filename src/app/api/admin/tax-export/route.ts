/**
 * Steuer-Vorbereitungs-Export (Bündel 13): CSV oder PDF je Monat —
 * Lohn-Kosten, Ausgaben (mit Beleg-Kennzeichnung) und Ausgangs-
 * rechnungen für den Steuerberater. Jeder Export wird in der
 * Protokoll-Kette eingetragen; seine Prüf-ID steht auf dem Dokument.
 * Ehrlich gekennzeichnet: Vorbereitung, keine Steuererklärung.
 */
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { recordDigest, recordProtocol, shortChecksum } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { taxCsv, taxData, taxPdf } from "@/lib/taxexport";
import { validMonth } from "@/lib/teamstats";

export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
  const url = new URL(req.url);
  const month = validMonth(url.searchParams.get("month"));
  if (!month) return NextResponse.json({ error: "Monat als YYYY-MM angeben." }, { status: 400 });
  const format = url.searchParams.get("format") === "pdf" ? "pdf" : "csv";

  const data = await taxData(company, me, month);
  const createdAt = new Date().toISOString();
  // Export in die Kette — die Prüf-ID auf dem Dokument verweist auf
  // genau diesen Eintrag (Inhalts-Prüfsumme der Export-Summen).
  const entry = await recordProtocol(company.id, {
    kind: "export.tax",
    actorEmail: me.email,
    actorName: me.name,
    summary: `Steuer-Vorbereitung ${month} exportiert (${format.toUpperCase()}) · Lohn ${data.payrollTotal.toFixed(2)} € · Ausgaben ${data.expensesTotal.toFixed(2)} € · Rechnungen ${data.invoicesGross.toFixed(2)} €`,
    refType: "export",
    refId: month,
    digest: recordDigest({
      month,
      payrollTotal: data.payrollTotal,
      expensesTotal: data.expensesTotal,
      invoicesGross: data.invoicesGross,
      expenses: data.expenses.map((e) => e.id),
    }),
  }).catch(() => null);
  const pruefId = entry ? shortChecksum(entry.checksum) : null;
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "export.tax",
    summary: `Steuer-Vorbereitung ${month} als ${format.toUpperCase()} exportiert${pruefId ? ` · Prüf-ID ${pruefId}` : ""}.`,
  }).catch(() => undefined);

  if (format === "pdf") {
    const pdf = await taxPdf(data, { createdAt, pruefId });
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="steuer-vorbereitung-${month}.pdf"`,
      },
    });
  }
  return new NextResponse(taxCsv(data, { createdAt, pruefId }), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="steuer-vorbereitung-${month}.csv"`,
    },
  });
}
