import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { listJson } from "@/lib/store";
import type { Invoice } from "@/lib/types";

/**
 * Geld-Übersicht (Bündel 8): offene + bezahlte + überfällige Rechnungen
 * aus den vorhandenen Rechnungs-Daten — Summen gesamt, je Monat und
 * je Kunde. Überfällig = Status „offen" und gesetztes Zahlungsziel
 * (dueDate) in der Vergangenheit; ohne Zahlungsziel zählt eine
 * Rechnung nur als offen (keine erfundene Fälligkeit).
 *
 * Offen: Rechnungen tragen kein Objekt-Feld — eine Aufschlüsselung
 * je Objekt und echte Rentabilität (Kosten je Auftrag) sind mit den
 * vorhandenen Daten nicht möglich und werden nicht erfunden.
 */

const enc = (email: string) => encodeURIComponent(email.toLowerCase());
const round2 = (v: number) => Math.round(v * 100) / 100;

export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });

  const members = await companyMembers(company.id);
  const people = [me, ...members.filter((m) => m.email.toLowerCase() !== me.email.toLowerCase())];
  const all: Invoice[] = [];
  for (const p of people) {
    all.push(...(await listJson<Invoice>(`tmax/invoices/${enc(p.email)}/`)));
  }
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const isOverdue = (i: Invoice) => i.status === "open" && Boolean(i.dueDate) && (i.dueDate as string) < today;

  const totals = {
    openCount: 0,
    openSum: 0,
    overdueCount: 0,
    overdueSum: 0,
    paidCount: 0,
    paidSum: 0,
    draftCount: 0,
    draftSum: 0,
  };
  const byMonth = new Map<string, { month: string; open: number; paid: number; overdue: number }>();
  const byClient = new Map<string, { client: string; open: number; paid: number; overdue: number; count: number }>();
  for (const inv of all) {
    const overdue = isOverdue(inv);
    const gross = inv.totalGross || 0;
    if (inv.status === "open") {
      totals.openCount += 1;
      totals.openSum += gross;
      if (overdue) {
        totals.overdueCount += 1;
        totals.overdueSum += gross;
      }
    } else if (inv.status === "paid") {
      totals.paidCount += 1;
      totals.paidSum += gross;
    } else {
      totals.draftCount += 1;
      totals.draftSum += gross;
    }
    const mk = (inv.createdAt || "").slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(mk)) {
      const m = byMonth.get(mk) || { month: mk, open: 0, paid: 0, overdue: 0 };
      if (inv.status === "open") m.open += gross;
      if (inv.status === "paid") m.paid += gross;
      if (overdue) m.overdue += gross;
      byMonth.set(mk, m);
    }
    const c = byClient.get(inv.client) || { client: inv.client, open: 0, paid: 0, overdue: 0, count: 0 };
    if (inv.status === "open") c.open += gross;
    if (inv.status === "paid") c.paid += gross;
    if (overdue) c.overdue += gross;
    c.count += 1;
    byClient.set(inv.client, c);
  }
  for (const key of Object.keys(totals) as (keyof typeof totals)[]) {
    if (key.endsWith("Sum")) totals[key] = round2(totals[key]);
  }
  const openInvoices = all
    .filter((i) => i.status === "open")
    .sort((a, b) => (a.dueDate || a.createdAt).localeCompare(b.dueDate || b.createdAt))
    .slice(0, 50)
    .map((i) => ({
      id: i.id,
      number: i.number,
      client: i.client,
      totalGross: i.totalGross,
      createdAt: i.createdAt,
      dueDate: i.dueDate || null,
      overdue: isOverdue(i),
    }));

  return NextResponse.json({
    totals,
    byMonth: [...byMonth.values()]
      .sort((a, b) => b.month.localeCompare(a.month))
      .map((m) => ({ ...m, open: round2(m.open), paid: round2(m.paid), overdue: round2(m.overdue) })),
    byClient: [...byClient.values()]
      .sort((a, b) => b.open + b.paid - (a.open + a.paid))
      .map((c) => ({ ...c, open: round2(c.open), paid: round2(c.paid), overdue: round2(c.overdue) })),
    openInvoices,
    /** Rechnungen haben kein Objekt-Feld — keine Objekt-/Rentabilitäts-Aufschlüsselung möglich. */
    byObjectAvailable: false,
  });
}
