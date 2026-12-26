/**
 * Steuer-Vorbereitung (Bündel 13): Alle lohn- und kostenrelevanten
 * Daten eines Monats in einer Datei für den Steuerberater —
 * Lohn-Kosten aus dem Lohn-Export (Bündel 8), die erfassten Ausgaben
 * (mit Belegen) und die Ausgangsrechnungen. Mit Prüfvermerk:
 * Erstellungsdatum, Zeitraum, Firma, Hinweis auf die lückenlose
 * Protokollierung (Prüfsummen-Kette) + Prüf-ID des Export-Eintrags.
 *
 * Ehrliche Grenze, überall mit abgedruckt: Das ist eine Vorbereitung
 * für den Steuerberater — KEINE Steuererklärung, keine zertifizierte
 * Abrechnung, keine Rechts- oder Steuerberatung.
 */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { expenseCategoryLabel, expenseTotals, listExpenses, type Expense } from "./expenses";
import { payrollMonth, type PayrollRow } from "./payroll";
import { PRUEF_NOTICE } from "./protocol";
import { listJson } from "./store";
import type { Company, Invoice, StoredUser } from "./types";
import { sealPdf } from "./pdf-proof";

export const TAX_DISCLAIMER =
  "Steuer-Vorbereitung für den Steuerberater — keine Steuererklärung, keine zertifizierte Abrechnung.";

export type TaxData = {
  month: string;
  companyName: string;
  payrollRows: PayrollRow[];
  payrollTotal: number;
  payrollHasAmounts: boolean;
  expenses: Expense[];
  expensesTotal: number;
  invoices: Invoice[];
  invoicesGross: number;
};

const round2 = (v: number) => Math.round(v * 100) / 100;
const enc = (email: string) => encodeURIComponent(email.toLowerCase());

export async function taxData(
  company: Company,
  owner: StoredUser,
  month: string,
): Promise<TaxData> {
  const { rows } = await payrollMonth(company, owner, month);
  const expenses = await listExpenses(company.id, month);
  const allInvoices = await listJson<Invoice>(`tmax/invoices/${enc(owner.email)}/`);
  const invoices = allInvoices
    .filter((i) => i.createdAt.slice(0, 7) === month && i.status !== "draft")
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return {
    month,
    companyName: company.name,
    payrollRows: rows,
    payrollTotal: round2(rows.reduce((sum, r) => sum + (r.totalAmount || 0), 0)),
    payrollHasAmounts: rows.some((r) => r.totalAmount !== undefined),
    expenses,
    expensesTotal: expenseTotals(expenses).total,
    invoices,
    invoicesGross: round2(invoices.reduce((sum, i) => sum + i.totalGross, 0)),
  };
}

const eur = (v: number) => v.toFixed(2).replace(".", ",");
const dec = (v: number) => v.toFixed(2).replace(".", ",");

export function taxCsv(data: TaxData, meta: { createdAt: string; pruefId: string | null }): string {
  const lines: string[] = [];
  lines.push("Stundello — Steuer-Vorbereitung");
  lines.push(`Firma;${data.companyName}`);
  lines.push(`Zeitraum;${data.month}`);
  lines.push(`Erstellt;${meta.createdAt}`);
  lines.push(`Hinweis;${TAX_DISCLAIMER}`);
  lines.push(`Prüfvermerk;${PRUEF_NOTICE}${meta.pruefId ? ` Prüf-ID: ${meta.pruefId}` : ""}`);
  lines.push("");
  lines.push("Lohn-Kosten (nur freigegebene Zeiten; Beträge nur mit hinterlegtem Stundenlohn)");
  lines.push("Mitarbeiter;E-Mail;Arbeitszeit (Std.);Nacht (Std.);Sonntag (Std.);Feiertag (Std.);Betrag (EUR)");
  for (const r of data.payrollRows) {
    lines.push(
      [
        r.name,
        r.email,
        dec(r.totalMinutes / 60),
        dec(r.nightMinutes / 60),
        dec(r.sundayMinutes / 60),
        dec(r.holidayMinutes / 60),
        r.totalAmount !== undefined ? eur(r.totalAmount) : "",
      ].join(";"),
    );
  }
  lines.push(`Summe Lohn-Kosten (soweit Stundenlöhne hinterlegt);;;;;;${eur(data.payrollTotal)}`);
  lines.push("");
  lines.push("Ausgaben (Belege liegen in Stundello an den Ausgaben)");
  lines.push("Datum;Kategorie;Händler;Notiz;Objekt;Betrag (EUR);Beleg");
  for (const e of data.expenses) {
    lines.push(
      [
        e.date,
        expenseCategoryLabel(e.category),
        e.merchant || "",
        e.note || "",
        e.siteName || "",
        eur(e.amount),
        e.receiptUrl ? "ja" : "nein",
      ].join(";"),
    );
  }
  lines.push(`Summe Ausgaben;;;;;${eur(data.expensesTotal)};`);
  lines.push("");
  lines.push("Ausgangsrechnungen (im Monat erstellt, ohne Entwürfe)");
  lines.push("Nummer;Kunde;Netto (EUR);MwSt. (EUR);Brutto (EUR);Status");
  for (const i of data.invoices) {
    lines.push([i.number, i.client, eur(i.totalNet), eur(i.totalVat), eur(i.totalGross), i.status].join(";"));
  }
  lines.push(`Summe Rechnungen (brutto);;;;${eur(data.invoicesGross)};`);
  return "﻿" + lines.join("\r\n") + "\r\n";
}

/* ── PDF (pdf-lib, gleiche ruhige Sprache wie die übrigen Exporte) ───── */

export async function taxPdf(
  data: TaxData,
  meta: { createdAt: string; pruefId: string | null },
): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const INK = rgb(0.07, 0.07, 0.07);
  const GREY = rgb(0.42, 0.42, 0.44);
  let page = doc.addPage([595, 842]);
  let y = 800;
  const line = (text: string, size: number, font = regular, color = INK, gap = size * 0.55) => {
    if (y < 64) {
      page = doc.addPage([595, 842]);
      y = 800;
    }
    page.drawText(text.slice(0, 110), { x: 48, y, size, font, color });
    y -= size + gap;
  };
  const footer = () => {
    page.drawText(
      `Erstellt mit Stundello · ${meta.createdAt.slice(0, 10)} · ${TAX_DISCLAIMER}`,
      { x: 48, y: 32, size: 8, font: regular, color: GREY },
    );
  };

  line("Steuer-Vorbereitung", 24, bold, INK, 10);
  line(`${data.companyName} · Monat ${data.month}`, 12, regular, INK, 6);
  line(TAX_DISCLAIMER, 10.5, regular, GREY, 4);
  line(`Prüfvermerk: ${PRUEF_NOTICE}`, 10.5, regular, GREY, 4);
  if (meta.pruefId) line(`Prüf-ID dieses Exports: ${meta.pruefId}`, 10.5, regular, GREY, 4);
  line(`Erstellt: ${new Date(meta.createdAt).toLocaleString("de-DE", { timeZone: "Europe/Berlin" })}`, 10.5, regular, GREY, 20);

  line("Lohn-Kosten (nur freigegebene Zeiten)", 14, bold, INK, 8);
  for (const r of data.payrollRows) {
    line(
      `${r.name} — ${(r.totalMinutes / 60).toLocaleString("de-DE", { minimumFractionDigits: 2 })} Std.${
        r.totalAmount !== undefined ? ` · ${eur(r.totalAmount)} EUR` : " · kein Stundenlohn hinterlegt"
      }`,
      11,
    );
  }
  line(
    data.payrollHasAmounts
      ? `Summe Lohn-Kosten: ${eur(data.payrollTotal)} EUR`
      : "Summe Lohn-Kosten: keine Beträge (keine Stundenlöhne hinterlegt) — Zeiten siehe Lohn-Export.",
    11.5,
    bold,
    INK,
    18,
  );

  line("Ausgaben", 14, bold, INK, 8);
  if (!data.expenses.length) line("Keine Ausgaben in diesem Monat.", 11);
  for (const e of data.expenses) {
    line(
      `${e.date} · ${expenseCategoryLabel(e.category)} · ${eur(e.amount)} EUR${e.merchant ? ` · ${e.merchant}` : ""}${e.receiptUrl ? " · Beleg liegt bei" : " · ohne Beleg"}`,
      11,
    );
  }
  line(`Summe Ausgaben: ${eur(data.expensesTotal)} EUR`, 11.5, bold, INK, 18);

  line("Ausgangsrechnungen (ohne Entwürfe)", 14, bold, INK, 8);
  if (!data.invoices.length) line("Keine Rechnungen in diesem Monat.", 11);
  for (const i of data.invoices) {
    line(`${i.number} · ${i.client} · ${eur(i.totalGross)} EUR brutto · ${i.status}`, 11);
  }
  line(`Summe Rechnungen: ${eur(data.invoicesGross)} EUR brutto`, 11.5, bold, INK, 10);
  footer();
  return sealPdf(doc);
}
