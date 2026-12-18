import { entriesAt, shiftsAt } from "@/lib/workdata";
import { NextResponse } from "next/server";
import { companyMembers, companyOfUser } from "@/lib/company";
import { findUser } from "@/lib/auth";
import { siteMatchFor } from "@/lib/geo";
import { listCompanyInvites } from "@/lib/invites";
import { materializeCompanyPlans } from "@/lib/plans";
import { currentUser } from "@/lib/session";
import { listJson } from "@/lib/store";
import { normalizeTask } from "@/lib/normalize";
import { breakMsTotal, inviteStatus, type ScheduleEntry, type Shift, type Task } from "@/lib/types";

const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;
const schedulePrefix = (email: string) => `tmax/schedule/${encodeURIComponent(email.toLowerCase())}/`;

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function sameDay(iso: string, dateStr: string): boolean {
  const d = new Date(iso);
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return key === dateStr;
}

/**
 * Team-Übersicht für Admins — nur die eigene Firma: Wer ist
 * im Einsatz, wer arbeitet heute wann/wo, welche Aufgaben stehen.
 * Ohne Firma gibt es kein Team (members leer, company null).
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (user.role !== "lead") {
    return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  }
  const me = await findUser(user.email);
  // companyOfUser statt nur companyOfOwner (BUG-FIX 13.12.2026, Stefan:
  // „wo stehen die 4 Entscheidungs-Container?"): Ein Admin, der einer
  // Firma beigetreten ist (nicht Inhaber), bekam hier keine Firma —
  // die Übersicht war leer und die vier Kacheln verschwanden.
  const company = me ? await companyOfUser(me) : null;
  if (!company) return NextResponse.json({ members: [], company: null });
  // Putzpläne: kommende Einsätze auffüllen, damit die Heute-Ansicht
  // des Betreibers (und der Arbeitskräfte) immer aktuell ist.
  await materializeCompanyPlans(company.id);
  const today = todayStr();
  const owner = me && company.ownerEmail.toLowerCase() !== me.email.toLowerCase() ? await findUser(company.ownerEmail) : null;
  const memberUsers = [...(owner ? [owner] : []), ...(await companyMembers(company.id))];
  const people = [
    ...(me
      ? [{ name: me.name, email: me.email, avatarUrl: me.avatarUrl, role: me.role, source: me.source, memberRole: "admin" as string }]
      : []),
    ...memberUsers.filter((m) => m.email.toLowerCase() !== me?.email.toLowerCase()).map((m) => ({
      name: m.name,
      email: m.email,
      avatarUrl: m.avatarUrl,
      role: m.role,
      source: m.source,
      memberRole: m.memberRole || "worker",
    })),
  ];
  const allTasks = (await listJson<Task>("tmax/tasks/")).map(normalizeTask);
  // PERFORMANCE (Stefan, 23:04 Uhr): Die Personen-Schleife lud
  // Schichten + Plan je Person SERIELL — jetzt PARALLEL je Person
  // und über alle Personen (Reihenfolge bleibt über map erhalten).
  const members = await Promise.all(
    people.map(async (u) => {
      const [shifts, planAll] = await Promise.all([
        shiftsAt(company.id, u.email),
        entriesAt(company.id, u.email),
      ]);
      const plan = planAll.filter((e) => e.date === today);
    const active = shifts.find((s) => s.status === "running" || s.status === "paused") || null;
    const todayShifts = shifts
      .filter((s) => sameDay(s.startAt, today))
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
    const tasksToday = allTasks.filter((t) => t.companyId === company.id && t.forEmail === u.email.toLowerCase() && t.date === today);
    // Offene Aufgaben: fällig bis heute und noch nicht abgeschlossen —
    // das ist die Arbeitsliste des Arbeitgebers, nicht nur der Tagesstand.
    const openTasks = allTasks
      .filter(
        (t) =>
          t.companyId === company.id &&
          t.forEmail === u.email.toLowerCase() &&
          !t.completedAt &&
          t.date <= today,
      )
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((t) => ({
        id: t.id,
        title: t.title,
        date: t.date,
        dueTime: t.dueTime,
        siteName: t.siteName,
        done: t.areas.filter((a) => a.done).length,
        total: t.areas.length,
      }));
    return {
      name: u.name,
      email: u.email,
      avatarUrl: u.avatarUrl,
      role: u.role,
      memberRole: u.memberRole,
      // Herkunft des Mitglieds (Lead-Messung) — der Admin sieht sie
      // dezent in der Team-Karte; fehlt sie, bleibt die Zeile weg.
      source: u.source,
      active: active
        ? {
            status: active.status,
            startAt: active.startAt,
            label: active.label,
            // Start-Standort + Objekt-Abgleich (Bündel 11): Der Admin
            // sieht in der Heute-Ansicht, WO im Einsatz wurde.
            startGeo: active.startGeo,
            site: (() => {
              const m = siteMatchFor(company.sites, active.label, active.startGeo);
              return m
                ? { name: m.site.name, address: m.site.address, distanceM: m.distanceM, radiusM: m.site.radiusM, within: m.within }
                : undefined;
            })(),
            // Pausenzeit heute (inkl. laufender Pause) — eigene Größe,
            // damit sie in der Übersicht nicht in der Arbeitszeit untergeht.
            breakMinutes: Math.round(breakMsTotal(active) / 60000),
            breakStartedAt: active.breaks?.find((b) => !b.endAt)?.startAt,
          }
        : null,
      todayShifts: todayShifts.map((s) => ({
        startAt: s.startAt,
        endAt: s.endAt,
        status: s.status,
        label: s.label,
        geoFlag: s.geoFlag,
        startGeo: s.startGeo,
        endGeo: s.endGeo,
        breakMinutes: Math.round(breakMsTotal(s) / 60000),
      })),
      todayPlan: plan.map((e) => ({
        startTime: e.startTime,
        endTime: e.endTime,
        title: e.title,
        label: e.label,
      })),
      tasksToday: tasksToday.map((t) => ({
        title: t.title,
        done: t.areas.filter((a) => a.done).length,
        total: t.areas.length,
      })),
      openTasks,
    };
    }),
  );
  // Heutige Putzplan-Einsätze je Objekt (aus den erzeugten Aufgaben) —
  // der Betreiber sieht auf einen Blick, was heute wo ansteht.
  const nameOf = new Map(people.map((p) => [p.email.toLowerCase(), p.name]));
  const plansToday = allTasks
    .filter((t) => t.companyId === company.id && t.planId && t.date === today)
    .map((t) => ({
      planId: t.planId as string,
      siteName: t.siteName || t.title,
      title: t.title,
      assigneeEmail: t.forEmail,
      assigneeName: nameOf.get(t.forEmail.toLowerCase()) || t.forEmail,
      startTime: t.dueTime,
      done: t.areas.filter((a) => a.done).length,
      total: t.areas.length,
      complete: Boolean(t.completedAt),
    }))
    .sort(
      (a, b) =>
        a.siteName.localeCompare(b.siteName) || (a.startTime || "").localeCompare(b.startTime || ""),
    );
  members.sort((a, b) => a.name.localeCompare(b.name));
  // Anwesenheit je ZEITPUNKT (Stefan, 20:32 Uhr): Nicht alle starten
  // gleichzeitig — „da" ist nur, wessen Schicht JETZT läuft; erwartet
  // werden nur die, deren frühester Einsatz heute bereits begonnen
  // hat (oder die schon laufen). So stimmt „x von y da" auch bei
  // gestaffelten Starts und Teil-Anwesenheit.
  const nowHHMM = new Date().toLocaleTimeString("de-DE", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const expectedNow = members.filter((m) => {
    if (m.active) return true;
    const starts = m.todayPlan.map((e) => e.startTime).filter(Boolean).sort();
    return starts.length > 0 && starts[0] <= nowHHMM;
  }).length;
  const summary = {
    total: members.length,
    present: members.filter((m) => m.active).length,
    expectedNow,
    plannedToday: members.filter((m) => m.todayPlan.length > 0).length,
    openTasks: members.reduce((sum, m) => sum + m.openTasks.length, 0),
  };
  const invites = (await listCompanyInvites(company.id)).map((i) => ({
    token: i.token,
    role: i.role,
    createdAt: i.createdAt,
    expiresAt: i.expiresAt,
    revokedAt: i.revokedAt,
    status: inviteStatus(i),
    usedBy: i.usedBy,
  }));
  return NextResponse.json({
    members,
    summary,
    plansToday,
    invites,
    company: {
      id: company.id,
      name: company.name,
      inviteCode: company.inviteCode,
      ownerEmail: company.ownerEmail,
      industry: company.industry,
      sites: company.sites || [],
    },
  });
}
