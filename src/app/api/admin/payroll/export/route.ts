import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { payrollPdf } from "@/lib/pdf";
import { payrollMonth } from "@/lib/payroll";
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
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 });
  if (me.role !== "lead") return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
  const url = new URL(req.url);
  const month = validMonth(url.searchParams.get("month"));
  if (!month) return NextResponse.json({ error: "Monat als YYYY-MM angeben." }, { status: 400 });
  const format = url.searchParams.get("format") === "pdf" ? "pdf" : "csv";

  const { rows, settings } = await payrollMonth(company, me, month);

  if (format === "pdf") {
    const pdf = await payrollPdf(rows, { companyName: company.name, month, settings });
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
  ].join(";");
  const lines = rows.map((r) =>
    [
      r.name,
      r.email,
      r.employmentKind || "",
      r.hourlyRate !== undefined ? dec(r.hourlyRate) : "",
      String(r.shiftsApproved),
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
    ].join(";"),
  );
  const note =
    "# Lohn-Export für das Lohnbüro — keine DATEV-zertifizierte Abrechnung. Grundlage: freigegebene Zeiten, Pausen/Fahrzeit abgezogen; Feiertage Bayern (berechnet).";
  const csv = "﻿" + [note, header, ...lines].join("\r\n") + "\r\n";
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="lohn-export-lohnbuero-${month}.csv"`,
    },
  });
}
