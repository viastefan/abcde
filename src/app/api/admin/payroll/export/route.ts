import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { payrollPdf } from "@/lib/pdf";
import { payrollMonth } from "@/lib/payroll";
import { PRUEF_NOTICE, recordDigest, recordProtocol, shortChecksum } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { validMonth } from "@/lib/teamstats";

/**
 * Lohn-Export (Bündel 8): CSV (Lohnbüro-freundlicher Aufbau,
 * Semikolon + BOM) oder lesbare PDF-Übersicht — je Monat, nur aus
 * FREIGEGEBENEN Zeiten, mit Zuschlags-Aufschlüsselung.
 * Ehrlich gekennzeichnet: Export für das Lohnbüro, keine
 * DATEV-zertifizierte Abrechnung.
 */

const dec = (v: number) => v.toFixed(2).replace(".", ",");
const hours = (minutes: number) => dec(minutes / 60);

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

  const { rows, settings } = await payrollMonth(company, me, month);

  // Bündel 13 (Prüfsicherheit): Jeder Lohn-Export wird in der
  // Protokoll-Kette eingetragen; seine Prüf-ID + der Prüfvermerk
  // stehen auf dem Dokument.
  const entry = await recordProtocol(company.id, {
    kind: "export.payroll",
    actorEmail: me.email,
    actorName: me.name,
    summary: `Lohn-Export ${month} (${format.toUpperCase()}) für das Lohnbüro erstellt`,
    refType: "export",
    refId: month,
    digest: recordDigest(
      rows.map((r) => ({ email: r.email, totalMinutes: r.totalMinutes, totalAmount: r.totalAmount })),
    ),
  }).catch(() => null);
  const pruefId = entry ? shortChecksum(entry.checksum) : null;
  // Export im Audit vermerken (wer, wann, welcher Zeitraum) — Sicherheits-Runde.
  const { recordAudit } = await import("@/lib/audit");
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "export.payroll",
    companyId: company.id,
    summary: `Lohn-Export ${month} (${format.toUpperCase()}) erstellt — nur freigegebene Zeiten${pruefId ? `, Prüf-ID ${pruefId}` : ""}.`,
  }).catch(() => undefined);
  const vermerk = `${PRUEF_NOTICE}${pruefId ? ` Prüf-ID: ${pruefId}` : ""}`;

  if (format === "pdf") {
    const pdf = await payrollPdf(rows, { companyName: company.name, month, settings, vermerk });
    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="lohn-export-lohnbuero-${month}.pdf"`,
      },
    });
  }

  const header = [
    "Mitarbeiter",
    "E-Mail",
    "Beschäftigungsart",
    "Stundenlohn (EUR)",
    "Freigegebene Schichten",
    "Davon Korrekturen",
    "Offene Schichten (nicht enthalten)",
    "Arbeitszeit netto (Std.)",
    "Nacht (Std.)",
    "Sonntag (Std.)",
    "Feiertag (Std.)",
    "Pausen (Std.)",
    "Fahrzeit (Std.)",
    "Nacht-Zuschlag %",
    "Sonntag-Zuschlag %",
    "Feiertag-Zuschlag %",
    "Grundlohn (EUR)",
    "Zuschlag Nacht (EUR)",
    "Zuschlag Sonntag (EUR)",
    "Zuschlag Feiertag (EUR)",
    "Summe (EUR)",
    "Urlaubstage (genehmigt)",
    "Kranktage (genehmigt)",
    "Sonstige Abwesenheitstage (genehmigt)",
    "Früh (Std.)",
    "Früh-Zuschlag %",
    "Zuschlag Früh (EUR)",
  ].join(";");
  const lines = rows.map((r) =>
    [
      r.name,
      r.email,
      r.employmentKind || "",
      r.hourlyRate !== undefined ? dec(r.hourlyRate) : "",
      String(r.shiftsApproved),
      String(r.corrections || 0),
      String(r.shiftsOpen),
      hours(r.totalMinutes),
      hours(r.nightMinutes),
      hours(r.sundayMinutes),
      hours(r.holidayMinutes),
      hours(r.breakMinutes),
      hours(r.driveMinutes),
      dec(settings.nightPct),
      dec(settings.sundayPct),
      dec(settings.holidayPct),
      r.baseAmount !== undefined ? dec(r.baseAmount) : "",
      r.nightAmount !== undefined ? dec(r.nightAmount) : "",
      r.sundayAmount !== undefined ? dec(r.sundayAmount) : "",
      r.holidayAmount !== undefined ? dec(r.holidayAmount) : "",
      r.totalAmount !== undefined ? dec(r.totalAmount) : "",
      String(r.vacationDays),
      String(r.sickDays),
      String(r.otherDays),
      hours(r.earlyMinutes || 0),
      dec(settings.earlyPct),
      r.earlyAmount !== undefined ? dec(r.earlyAmount) : "",
    ].join(";"),
  );
  const note =
    "# Lohn-Export für das Lohnbüro — keine DATEV-zertifizierte Abrechnung. Grundlage: freigegebene Zeiten, Pausen/Fahrzeit abgezogen; Feiertage Bayern (berechnet).";
  const pruefLine = `# Prüfvermerk: ${vermerk}`;
  const csv = "﻿" + [note, pruefLine, header, ...lines].join("\r\n") + "\r\n";
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="lohn-export-lohnbuero-${month}.csv"`,
    },
  });
}
