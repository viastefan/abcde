import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfOwner , adminCompanyOf } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { listTerms, saveTerms } from "@/lib/terms";
import type { EmployeeTerms } from "@/lib/types";

async function adminCompany() {
  const session = await currentUser();
  if (!session) return { error: "Bitte melde dich neu an.", status: 401 } as const;
  const me = await findUser(session.email);
  if (!me || me.role !== "lead") return { error: "Das darf nur die Leitung.", status: 403 } as const;
  const company = await adminCompanyOf(me);
  if (!company) return { error: "Du bist noch in keiner Firma.", status: 404 } as const;
  return { me, company } as const;
}

/**
 * Vertrags-Soll (Integrationsplan Phase 5): EmployeeTerms je
 * Mitarbeiter lesen/schreiben (Änderungen nur zum Monatsanfang —
 * der Datensatz trägt sein validFrom als Schlüssel).
 */
export async function GET(req: Request) {
  const ctx = await adminCompany();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const email = new URL(req.url).searchParams.get("email")?.toLowerCase();
  if (!email) return NextResponse.json({ error: "E-Mail fehlt." }, { status: 400 });
  return NextResponse.json({ terms: await listTerms(ctx.company.id, email) });
}

export async function PUT(req: Request) {
  const ctx = await adminCompany();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").toLowerCase();
  const members = await companyMembers(ctx.company.id);
  const isMember = email === ctx.company.ownerEmail || members.some((m) => m.email.toLowerCase() === email);
  if (!isMember) return NextResponse.json({ error: "Person nicht in der Firma." }, { status: 404 });
  const validFrom = String(body.validFrom || "");
  if (!/^\d{4}-\d{2}-01$/.test(validFrom)) {
    return NextResponse.json({ error: "Änderungen gelten ab einem Monatsanfang (YYYY-MM-01)." }, { status: 400 });
  }
  const weeklyTarget: EmployeeTerms["weeklyTarget"] = {};
  const raw = body.weeklyTarget && typeof body.weeklyTarget === "object" ? body.weeklyTarget : {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const day = Number(k);
    const minutes = Number(v);
    if (Number.isInteger(day) && day >= 0 && day <= 6 && Number.isFinite(minutes) && minutes >= 0 && minutes <= 24 * 60) {
      weeklyTarget[day] = Math.round(minutes);
    }
  }
  const terms: EmployeeTerms = {
    companyId: ctx.company.id,
    userEmail: email,
    validFrom,
    weeklyTarget,
    vacationDays: Math.min(60, Math.max(0, Number(body.vacationDays) || 20)),
  };
  await saveTerms(terms);
  return NextResponse.json({ terms });
}
