import { logged } from "@/lib/logged";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfOwner , adminCompanyOf } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { getJson, updateJson } from "@/lib/store";
import type { Company, PlanningSettings } from "@/lib/types";

const companyPath = (id: string) => `tmax/companies/${id}.json`;

/**
 * Planungs-Einstellungen (Integrationsplan): Ruhezeit, Wochen-Cap,
 * Fehlzeiten-Modus, Rundung — als Firmen-Objekt, von der Engine und
 * der Bewertung gelesen (lib/assignment.planningSettings).
 */
export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me || me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const company = await adminCompanyOf(me);
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 404 });
  return NextResponse.json({ planning: company.planning || null });
}

async function runPut(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me || me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const company = await adminCompanyOf(me);
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const planning: PlanningSettings = {
    restHours: Math.min(24, Math.max(0, Number(body.restHours) || 11)),
    weeklyCapHours: Math.min(80, Math.max(0, Number(body.weeklyCapHours) || 48)),
    absenceMode: body.absenceMode === "kompensieren" ? "kompensieren" : "reduzieren",
    roundingDurationMinutes: [0, 1, 5, 10, 15].includes(Number(body.roundingDurationMinutes))
      ? Number(body.roundingDurationMinutes)
      : 5,
  };
  const updated = await updateJson<Company>(companyPath(company.id), (current) =>
    current ? { ...current, planning } : { ...company, planning },
  );
  const fresh = updated || (await getJson<Company>(companyPath(company.id)));
  return NextResponse.json({ planning: fresh?.planning || planning });
}

export const PUT = logged("plan", runPut, () => "Planungsregeln geändert");
