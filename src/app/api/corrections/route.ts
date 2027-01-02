import { clientStop } from "@/lib/client-gate";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser, leadsCompany } from "@/lib/company";
import { listCorrections } from "@/lib/corrections";
import { selfOnly } from "@/lib/self-view";
import { currentUser } from "@/lib/session";
import { listJson } from "@/lib/store";
import { missingFromPlan } from "@/lib/correction-check";
import { submitCorrection } from "@/lib/submit/correction";
import { schedulePrefix } from "@/lib/planning";
import { companyAutomations, type ScheduleEntry, type Shift } from "@/lib/types";

const ownShifts = (email: string) => listJson<Shift>(`tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`);
const ownSchedule = (email: string) => listJson<ScheduleEntry>(schedulePrefix(email));

/**
 * Zeit-Nachtrag (Bündel 10): Arbeitskraft reicht eine vergessene Zeit
 * ein (Datum, Objekt, Start/Ende, Pausen-Dauer, kurzer Grund). Der
 * Antrag steht ausstehend in der Admin-Freigabe — eine Schicht
 * entsteht erst bei Freigabe (/api/admin/corrections).
 */

async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  return { session, me, company };
}

/**
 * Eigene Nachträge (die Leitung sieht zusätzlich alle der Firma). Leitung heißt: führt genau diese Firma, nicht bloß Rolle „lead"
 * (02.01.2027). Mit `?mine=1` (Mitarbeitersicht) kommt auch bei der Leitung nur das Eigene.
 */
export async function GET(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ company: null, corrections: [] });
  const all = await listCorrections(company.id);
  const lead = leadsCompany(me, company) && !selfOnly(req);
  const corrections = lead ? all : all.filter((c) => c.userEmail.toLowerCase() === me.email.toLowerCase());
  const mine = all.filter((c) => c.userEmail.toLowerCase() === me.email.toLowerCase());
  const [shifts, schedule] = await Promise.all([ownShifts(me.email), ownSchedule(me.email)]);
  const suggestions = missingFromPlan({ shifts, schedule, corrections: mine }).map((e) => ({
    date: e.date,
    startTime: e.startTime,
    endTime: e.endTime,
    label: e.label || e.title,
  }));
  return NextResponse.json({
    company: { id: company.id, name: company.name },
    me: { email: me.email, name: me.name, role: me.role },
    corrections,
    suggestions,
    autoCheck: companyAutomations(company).correctionAutoCheck,
  });
}

/** Nachtrag einreichen. */
export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) {
    return NextResponse.json(
      { error: "Nachträge laufen über deine Firma — tritt zuerst einer bei oder lege eine an." },
      { status: 400 },
    );
  }
  // Auftraggeber gehören nicht zum Team (lib/client-gate).
  const stop = clientStop(me, company);
  if (stop) return stop;
  const body = await req.json().catch(() => ({}));
  const out = await submitCorrection(me, company, body);
  return NextResponse.json(out.data, { status: out.status });
}
