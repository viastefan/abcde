import { NextResponse } from "next/server";
import { listAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers } from "@/lib/company";
import { currentUser } from "@/lib/session";

/**
 * Audit-Log — nur für Admins, nur die EIGENE Firma (Sicherheits-Runde,
 * 13.12.2026: vorher sah jeder Admin die letzten Einträge aller Firmen).
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (user.role !== "lead") {
    return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  }
  const me = await findUser(user.email);
  const company = me ? await adminCompanyOf(me) : null;
  if (!company) return NextResponse.json({ entries: [] });
  const members = await companyMembers(company.id);
  const emails = [company.ownerEmail, ...members.map((m) => m.email)];
  return NextResponse.json({ entries: await listAudit({ companyId: company.id, emails }, 60) });
}
