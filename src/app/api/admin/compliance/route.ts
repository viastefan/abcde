import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { planningSettings } from "@/lib/assignment";
import { companyMembers, companyOfOwner , adminCompanyOf } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { RULES } from "@/lib/region";
import { evaluateMonth } from "@/lib/terms";
import type { StoredUser } from "@/lib/types";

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
 * ArbZG-Hinweise (Integrationsplan Nr. 99, Rest): Die Pausen-/
 * Ruhezeit-Engine (lib/terms.evaluateMonth) lief bisher ungenutzt —
 * dieser Endpunkt wertet den Monat je Person aus und liefert NUR
 * die Tage mit Auffälligkeiten (Pause zu kurz, über 10 Std.,
 * Ruhezeit unter dem Firmen-Wert). Ehrlich als HINWEIS markiert —
 * keine Rechtsberatung, keine automatische Korrektur.
 */
export async function GET(req: Request) {
  const ctx = await adminCompany();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const now = new Date();
  const monthParam = new URL(req.url).searchParams.get("month") || "";
  const month = /^\d{4}-\d{2}$/.test(monthParam)
    ? monthParam
    : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const [members, owner] = await Promise.all([
    companyMembers(ctx.company.id),
    findUser(ctx.company.ownerEmail),
  ]);
  const people: StoredUser[] = [
    ...(owner ? [owner] : []),
    ...members.filter((m) => m.email.toLowerCase() !== ctx.company.ownerEmail),
  ];
  const settings = planningSettings(ctx.company);

  const results = await Promise.all(
    people.map(async (u) => {
      const { days } = await evaluateMonth({ companyId: ctx.company.id, user: u, month, settings });
      const flagged = days
        .filter((d) => d.flags.length > 0)
        .map((d) => ({
          date: d.date,
          flags: d.flags,
          netMinutes: d.netMinutes,
          stampedBreakMinutes: d.stampedBreakMinutes,
          requiredBreakMinutes: d.requiredBreakMinutes,
        }));
      return flagged.length > 0 ? { email: u.email, name: u.name, days: flagged } : null;
    }),
  );

  return NextResponse.json({
    month,
    restHours: settings.restHours,
    dayMax: RULES[settings.country || "DE"].dayMax,
    people: results.filter(Boolean),
  });
}
