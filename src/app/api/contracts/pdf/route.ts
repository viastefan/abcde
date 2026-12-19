/**
 * Kundenvertrag als PDF (13.12.2026). Nur eigene Verträge (wie
 * GET /api/contracts). Wurde der Vertrag aus einer Vorlage gespeichert,
 * steht der Vertragstext darunter.
 */
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { contractStatus, dateDe, monthlyValue } from "@/lib/contracts";
import { currentUser } from "@/lib/session";
import { listJson } from "@/lib/store";
import { fileSlug, type SavedDoc } from "@/lib/templates";
import { CONTRACT_SERVICES, CONTRACT_STATUS, formatEuro, type Contract } from "@/lib/types";
import { pdfResponse, textDocPdf, type DocRow } from "../../templates/doc-pdf";

const contractPrefix = (email: string) => `tmax/contracts/${encodeURIComponent(email.toLowerCase())}/`;
const docPrefix = (email: string) => `tmax/template-docs/${encodeURIComponent(email.toLowerCase())}/`;

export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") || "";
  const contracts = await listJson<Contract>(contractPrefix(session.email));
  const c = contracts.find((x) => x.id === id);
  if (!c) return NextResponse.json({ error: "Vertrag nicht gefunden." }, { status: 404 });
  const me = await findUser(session.email);
  const company = me ? await companyOfUser(me).catch(() => null) : null;
  const docs = await listJson<SavedDoc>(docPrefix(session.email)).catch(() => [] as SavedDoc[]);
  const doc = docs.filter((d) => d.contractId === c.id).sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt))[0];

  const value = monthlyValue(c);
  const rows: DocRow[] = [
    { left: "Kunde", right: c.client },
    ...(c.site ? [{ left: "Objekt", right: c.site }] : []),
    { left: "Leistung", right: CONTRACT_SERVICES[c.service || "unterhalt"] },
    {
      left: "Abrechnung",
      right: c.billing === "pauschal" ? `${formatEuro(c.monthlyFee || 0)} Pauschale im Monat` : `${formatEuro(c.hourlyRate)} je Stunde`,
    },
    ...(c.hoursPerMonth ? [{ left: "Stunden im Monat", right: `${String(c.hoursPerMonth).replace(".", ",")} Std.` }] : []),
    ...(c.rhythm ? [{ left: "Turnus", right: c.rhythm }] : []),
    { left: "Beginn", right: c.startDate ? dateDe(c.startDate) : "offen" },
    { left: "Ende", right: c.endDate ? dateDe(c.endDate) : "unbefristet" },
    ...(c.noticeMonths !== undefined ? [{ left: "Kündigungsfrist", right: `${c.noticeMonths} ${c.noticeMonths === 1 ? "Monat" : "Monate"}` }] : []),
    ...(c.contactName || c.contactEmail ? [{ left: "Ansprechpartner", right: [c.contactName, c.contactEmail].filter(Boolean).join(", ") }] : []),
    { left: "Stand", right: CONTRACT_STATUS[contractStatus(c)] },
    ...(value > 0 ? [{ left: "Monatswert netto", right: formatEuro(value), strong: true }] : []),
  ];
  const text = [doc?.text, c.note ? `Notiz: ${c.note}` : ""].filter(Boolean).join("\n\n");
  const pdf = await textDocPdf({
    issuer: company?.name,
    title: doc?.title || `Vertrag ${c.client}`,
    subtitle: `Stand ${new Date().toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" })}`,
    rows,
    text: text || undefined,
  });
  return pdfResponse(pdf, `vertrag-${fileSlug(c.client)}.pdf`);
}
