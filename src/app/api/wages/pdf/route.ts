/**
 * Lohnzettel und Arbeitsvertrag als PDF (13.12.2026, Stefan: „Lohnzettel
 * alles als PDF Download").
 *
 *   ?month=YYYY-MM                 eigener Lohnzettel des Monats
 *   ?month=YYYY-MM&email=…         Lohnzettel einer Person (nur Leitung)
 *   ?month=YYYY-MM&all=1           alle Lohnzettel des Monats in einem PDF (nur Leitung)
 *   ?kind=employment[&email=…]     Arbeitsvertrag (eigener; fremder nur Leitung)
 *
 * Rechte nur hier auf dem Server: wer nicht zur Leitung gehört, bekommt
 * immer nur das eigene Dokument, egal was in der Adresse steht.
 */
import { getAmendment } from "@/lib/amendments";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers, companyOfUser } from "@/lib/company";
import { payrollMonth, type PayrollRow } from "@/lib/payroll";
import { currentUser } from "@/lib/session";
import { validMonth } from "@/lib/teamstats";
import type { Company, StoredUser } from "@/lib/types";
import { getEmployment, lastMonths, PAY_METHOD_LABEL, wageLines, type WageLine } from "@/lib/wages";
import { mergePdfs, pdfResponse, textDocPdf, type DocRow } from "../../templates/doc-pdf";

const euro = (v: number) => v.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const hours = (min: number) => `${(min / 60).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} Std.`;
const monthName = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString("de-DE", { month: "long", year: "numeric" });
const dayDe = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" }) : "";
const STATUS: Record<WageLine["status"], string> = {
  "ohne-vertrag": "Ohne Stundenlohn",
  offen: "Noch nicht freigegeben",
  freigegeben: "Freigegeben",
  ausgezahlt: "Ausgezahlt",
};
const FOOT =
  "Brutto-Übersicht aus freigegebenen Arbeitszeiten, Stundenlohn und Zuschlägen. Dies ist keine Lohnabrechnung im Sinne des Steuer- und Sozialversicherungsrechts; Steuern und Abgaben rechnet das Lohnbüro.";

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "person";

async function inCompany(company: Company, email: string): Promise<boolean> {
  if (email === company.ownerEmail.toLowerCase()) return true;
  const members = await companyMembers(company.id);
  return members.some((m) => m.email.toLowerCase() === email);
}

function payslip(company: Company, line: WageLine, row: PayrollRow | undefined) {
  const rows: DocRow[] = [
    { left: "Stand", right: STATUS[line.status] },
    { left: "Freigegebene Schichten", right: String(line.shifts) },
    { left: "Arbeitszeit netto", right: hours(line.minutes) },
  ];
  // Aufschlüsselung nur, wenn sie zum Betrag passt (keine späteren Änderungen).
  const breakdown = row && !line.changedSinceApproval ? row : undefined;
  if (breakdown) {
    if (breakdown.nightMinutes > 0) rows.push({ left: "davon Nacht", right: hours(breakdown.nightMinutes) });
    if (breakdown.sundayMinutes > 0) rows.push({ left: "davon Sonntag", right: hours(breakdown.sundayMinutes) });
    if (breakdown.holidayMinutes > 0) rows.push({ left: "davon Feiertag", right: hours(breakdown.holidayMinutes) });
  }
  if (line.rates) for (const r of line.rates) rows.push({ left: "Stundenlohn", right: `${euro(r.rate)} für ${hours(r.minutes)}` });
  else if (line.hourlyRate) rows.push({ left: "Stundenlohn", right: euro(line.hourlyRate) });
  if (breakdown?.totalAmount !== undefined) {
    rows.push({ left: "Grundlohn", right: euro(breakdown.baseAmount || 0) });
    if (breakdown.nightAmount) rows.push({ left: "Zuschlag Nacht", right: euro(breakdown.nightAmount) });
    if (breakdown.earlyAmount) rows.push({ left: `Zuschlag Früh (${hours(breakdown.earlyMinutes || 0)})`, right: euro(breakdown.earlyAmount) });
    if (breakdown.sundayAmount) rows.push({ left: "Zuschlag Sonntag", right: euro(breakdown.sundayAmount) });
    if (breakdown.holidayAmount) rows.push({ left: "Zuschlag Feiertag", right: euro(breakdown.holidayAmount) });
  }
  rows.push({ left: "Brutto", right: line.amount === null ? "Kein Stundenlohn hinterlegt" : euro(line.amount), strong: true });
  if (line.record) rows.push({ left: "Freigegeben", right: `${dayDe(line.record.approvedAt)}, ${line.record.approvedByName}` });
  if (line.record?.paidAt) rows.push({ left: "Ausgezahlt", right: `${dayDe(line.record.paidAt)}, ${PAY_METHOD_LABEL[line.record.method || "ueberweisung"]}` });
  if (line.record?.receipt) rows.push({ left: "Eingang", right: line.record.receipt.ok ? `Bestätigt am ${dayDe(line.record.receipt.at)}` : `Als fehlend gemeldet am ${dayDe(line.record.receipt.at)}` });
  if (line.record?.reference) rows.push({ left: "Verwendungszweck", right: line.record.reference });
  if (line.record) rows.push({ left: "Prüfsumme", right: line.record.proofDigest.slice(0, 16) });
  const notes: string[] = [];
  if (line.shiftsOpen > 0) notes.push(`${line.shiftsOpen} weitere ${line.shiftsOpen === 1 ? "Schicht wartet" : "Schichten warten"} noch auf Freigabe und ${line.shiftsOpen === 1 ? "ist" : "sind"} nicht enthalten.`);
  if (line.changedSinceApproval) notes.push("Seit der Freigabe haben sich Zeiten geändert; der Betrag zeigt den freigegebenen Stand.");
  return textDocPdf({
    issuer: company.name,
    title: `Lohnzettel ${monthName(line.month)}`,
    subtitle: `${line.name}, ${line.email}`,
    rows,
    text: notes.join("\n\n") || undefined,
    footnote: FOOT,
  });
}

export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  const admin = await adminCompanyOf(me);
  const url = new URL(req.url);
  const myEmail = me.email.toLowerCase();
  const asked = (url.searchParams.get("email") || "").toLowerCase().trim();
  // Fremde Adresse nur für die Leitung und nur innerhalb der eigenen Firma.
  let email = myEmail;
  if (asked && asked !== myEmail) {
    if (!admin) return NextResponse.json({ error: "Du kannst nur deine eigenen Dokumente laden." }, { status: 403 });
    if (!(await inCompany(admin, asked))) return NextResponse.json({ error: "Diese Person gehört nicht zur Firma." }, { status: 403 });
    email = asked;
  }
  const scopeCompany: Company = admin && email !== myEmail ? admin : company;

  if (url.searchParams.get("kind") === "change") {
    const a = await getAmendment(scopeCompany.id, url.searchParams.get("id") || "", email);
    if (!a) return NextResponse.json({ error: "Diese Vertragsänderung gibt es nicht." }, { status: 404 });
    const turn = (x: string, y: string) => (x === y ? `${x}, bleibt` : `${x}, künftig ${y}`);
    const week = (n?: number) => (n ? String(n) : "nicht festgelegt");
    const state = { offen: "Wartet auf Zustimmung", angenommen: `Zugestimmt am ${dayDe(a.decidedAt)}`, abgelehnt: `Abgelehnt am ${dayDe(a.decidedAt)}`, zurueckgezogen: `Zurückgezogen am ${dayDe(a.decidedAt)}` }[a.status];
    const pdf = await textDocPdf({
      issuer: scopeCompany.name,
      title: "Vertragsänderung",
      subtitle: `${a.name}, ${a.email}`,
      rows: [
        { left: "Gilt ab", right: dayDe(`${a.from}T12:00:00`), strong: true },
        { left: "Stundenlohn", right: turn(euro(a.before.hourlyRate), euro(a.after.hourlyRate)) },
        { left: "Art", right: turn(a.before.kind, a.after.kind) },
        { left: "Stunden je Woche", right: turn(week(a.before.hoursPerWeek), week(a.after.hoursPerWeek)) },
        { left: "Grund", right: a.reason },
        { left: "Vorgeschlagen", right: `${dayDe(a.at)}, ${a.byName}` },
        { left: "Stand", right: state },
        ...(a.signedName ? [{ left: "Zugestimmt von", right: a.signedName }] : []),
        ...(a.comment ? [{ left: "Antwort", right: a.comment }] : []),
        { left: "Prüfsumme", right: a.termsDigest.slice(0, 16) },
      ],
      text: a.status === "angenommen" ? "Alles andere aus dem bisherigen Vertrag gilt unverändert weiter." : "Solange keine Zustimmung vorliegt, gilt der bisherige Vertrag unverändert weiter.",
      footnote: "In Stundello vorgeschlagen und beantwortet. Name, Zeitpunkt und Prüfsumme stehen im Protokoll der Firma.",
    });
    return pdfResponse(pdf, `vertragsaenderung-${slug(a.name)}-${a.from}.pdf`);
  }

  if (url.searchParams.get("kind") === "employment") {
    const e = await getEmployment(scopeCompany.id, email);
    if (!e) return NextResponse.json({ error: "Es gibt noch keinen Arbeitsvertrag in der App." }, { status: 404 });
    const person = email === myEmail ? me : ((await findUser(email)) as StoredUser | null);
    const rows: DocRow[] = [
      { left: "Art", right: e.kind },
      { left: "Stundenlohn", right: euro(e.hourlyRate) },
      ...(e.hoursPerWeek ? [{ left: "Stunden je Woche", right: String(e.hoursPerWeek) }] : []),
      ...(e.startDate ? [{ left: "Beginn", right: dayDe(`${e.startDate}T12:00:00`) }] : []),
      { left: "Angeboten", right: `${dayDe(e.at)}, ${e.byName}` },
      {
        left: "Stand",
        right: e.status === "unterschrieben" ? `In der App unterschrieben am ${dayDe(e.signedAt)}` : e.status === "angeboten" ? "Wartet auf Unterschrift" : "Liegt auf Papier vor",
      },
      ...(e.signedName ? [{ left: "Unterschrieben von", right: e.signedName }] : []),
      { left: "Prüfsumme der Bedingungen", right: e.termsDigest.slice(0, 16) },
    ];
    const pdf = await textDocPdf({
      issuer: scopeCompany.name,
      title: "Arbeitsvertrag",
      subtitle: `${person?.name || email}, ${email}`,
      rows,
      text: e.note,
      footnote: "Zusammenfassung der in der App vereinbarten Bedingungen. Name, Zeitpunkt und Prüfsumme der Unterschrift stehen im Protokoll der Firma.",
    });
    return pdfResponse(pdf, `arbeitsvertrag-${slug(person?.name || email)}.pdf`);
  }

  const month = validMonth(url.searchParams.get("month")) || lastMonths(1)[0];

  if (url.searchParams.get("all") === "1") {
    if (!admin) return NextResponse.json({ error: "Nur die Leitung lädt alle Lohnzettel." }, { status: 403 });
    const [lines, { rows }] = await Promise.all([wageLines(admin, me, month), payrollMonth(admin, me, month)]);
    const withPay = lines.filter((l) => l.shifts > 0 || l.record);
    if (!withPay.length) return NextResponse.json({ error: "In diesem Monat gibt es noch keine Lohnzettel." }, { status: 404 });
    const parts = [];
    for (const l of withPay) parts.push(await payslip(admin, l, rows.find((r) => r.email.toLowerCase() === l.email.toLowerCase())));
    return pdfResponse(await mergePdfs(parts), `lohnzettel-${month}-alle.pdf`);
  }

  const owner = admin && email !== myEmail ? admin : company;
  const [[line], { rows }] = await Promise.all([wageLines(owner, me, month, email), payrollMonth(owner, me, month)]);
  if (!line) return NextResponse.json({ error: "Für diesen Monat gibt es keinen Lohnzettel." }, { status: 404 });
  const pdf = await payslip(owner, line, rows.find((r) => r.email.toLowerCase() === email));
  return pdfResponse(pdf, `lohnzettel-${month}-${slug(line.name)}.pdf`);
}
