import { entriesAt } from "@/lib/workdata";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { getAvailabilityV2, listExceptions, windowsForDate } from "@/lib/availability2";
import { addDays, listDemands } from "@/lib/assignment";
import { companyMembers, companyOfOwner , adminCompanyOf } from "@/lib/company";
import { absencePrefix, approvedAbsenceOn } from "@/lib/planning";
import { berlinDateStr } from "@/lib/planist";
import { currentUser } from "@/lib/session";
import { listJson } from "@/lib/store";
import { weekdayOf, type Absence, type ScheduleEntry } from "@/lib/types";

const schedulePrefix = (email: string) => `tmax/schedule/${encodeURIComponent(email.toLowerCase())}/`;

/**
 * Dashboard-Karte „Verfügbarkeiten" (Integrationsplan Phase 1):
 * Heute + morgen je Person (da / abwesend / nicht verfügbar) und die
 * Bedarfs-Deckung je Objekt (Soll/Ist-Balken).
 */
export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me || me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const company = await adminCompanyOf(me);
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 404 });

  const members = await companyMembers(company.id);
  const people = [
    { name: me.name, email: me.email },
    ...members
      .filter((m) => m.email.toLowerCase() !== me.email.toLowerCase())
      .map((m) => ({ name: m.name, email: m.email })),
  ];
  const absences = await listJson<Absence>(absencePrefix(company.id));
  const today = berlinDateStr(new Date());
  const days = [today, addDays(today, 1)];

  const personDays = [];
  for (const p of people) {
    const availability = await getAvailabilityV2(company.id, p.email);
    const exceptions = await listExceptions(company.id, p.email);
    personDays.push({
      name: p.name,
      email: p.email,
      days: days.map((date) => {
        const absence = approvedAbsenceOn(absences, p.email, date);
        const windows = windowsForDate(availability, exceptions, date);
        return {
          date,
          status: absence ? "abwesend" : windows === "off" ? "off" : windows === null ? "offen" : "verfuegbar",
          absenceKind: absence?.kind,
        };
      }),
    });
  }

  const demands = (await listDemands(company.id)).filter((d) => d.active);
  const allEntries: ScheduleEntry[] = [];
  for (const p of people) allEntries.push(...(await entriesAt(company.id, p.email)));
  const coverage = days.flatMap((date) =>
    demands
      .filter((d) => d.weekdays.includes(weekdayOf(date)) && date >= d.validFrom && (!d.validTo || date <= d.validTo))
      .map((d) => ({
        date,
        siteName: d.siteName,
        startTime: d.startTime,
        endTime: d.endTime,
        needed: d.headcount,
        filled: allEntries.filter(
          (e) => e.date === date && (e.demandId === d.id || ((e.label || e.title) === d.siteName && e.startTime === d.startTime)),
        ).length,
      })),
  );

  return NextResponse.json({ days, people: personDays, coverage });
}
