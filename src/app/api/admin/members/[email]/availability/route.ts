import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { getAvailabilityV2, listExceptions, windowsForDate } from "@/lib/availability2";
import { addDays } from "@/lib/assignment";
import { companyMembers, companyOfOwner , adminCompanyOf } from "@/lib/company";
import { absencePrefix, approvedAbsenceOn } from "@/lib/planning";
import { berlinDateStr } from "@/lib/planist";
import { currentUser } from "@/lib/session";
import { listJson } from "@/lib/store";
import type { Absence } from "@/lib/types";

/**
 * Admin-Sicht auf die Verfügbarkeit eines Mitglieds (Integrationsplan
 * Phase 1): Wochenraster + die nächsten 14 Tage als Tagesstreifen
 * (verfügbar / eingeschränkt / nicht verfügbar / abwesend).
 */
export async function GET(_req: Request, ctx: { params: Promise<{ email: string }> }) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me || me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const company = await adminCompanyOf(me);
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 404 });
  const { email } = await ctx.params;
  const target = decodeURIComponent(email).toLowerCase();
  const members = await companyMembers(company.id);
  const isMember =
    target === company.ownerEmail || members.some((m) => m.email.toLowerCase() === target);
  if (!isMember) return NextResponse.json({ error: "Person nicht in der Firma." }, { status: 404 });

  const availability = await getAvailabilityV2(company.id, target);
  const exceptions = await listExceptions(company.id, target);
  const absences = (await listJson<Absence>(absencePrefix(company.id))).filter(
    (a) => a.userEmail.toLowerCase() === target,
  );
  const today = berlinDateStr(new Date());
  const days = Array.from({ length: 14 }, (_, i) => {
    const date = addDays(today, i);
    const absence = approvedAbsenceOn(absences, target, date);
    const windows = windowsForDate(availability, exceptions, date);
    return {
      date,
      status: absence ? "abwesend" : windows === "off" ? "off" : windows === null ? "offen" : windows.length ? "verfuegbar" : "off",
      absenceKind: absence?.kind,
      windows: windows && windows !== "off" ? windows : undefined,
    };
  });
  return NextResponse.json({ availability, exceptions, days });
}
