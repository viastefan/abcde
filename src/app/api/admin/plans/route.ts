import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import {
  listPlans,
  materializeCompanyPlans,
  materializePlan,
  planPath,
  removeFutureOccurrences,
  todayStr,
} from "@/lib/plans";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, listJson, putJson } from "@/lib/store";
import { suggestTaskIcon, TASK_ICON_KEYS } from "@/lib/taskicons";
import { planDaysLabel, type CleaningPlan, type CleaningPlanArea, type Task } from "@/lib/types";

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}
function cleanTime(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : undefined;
}
function cleanDate(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}
function cleanWeekdays(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort(
    (a, b) => a - b,
  );
}
function cleanAreas(input: unknown): CleaningPlanArea[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > 24) return null;
  const out: CleaningPlanArea[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return null;
    const item = raw as { label?: unknown; icon?: unknown };
    const label = cleanText(item.label, 60);
    if (!label) return null;
    const icon =
      typeof item.icon === "string" && TASK_ICON_KEYS.includes(item.icon)
        ? item.icon
        : suggestTaskIcon(label);
    out.push({ label, icon });
  }
  return out;
}

async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  if (me.role !== "lead") return { error: NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 }) };
  const company = await companyOfUser(me);
  if (!company) return { error: NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 }) };
  return { session, me, company };
}

/** Person (Mitglied oder Inhaber) als Plan-Verantwortliche auflösen. */
async function resolveAssignee(
  companyId: string,
  meEmail: string,
  meName: string,
  email: string,
): Promise<{ email: string; name: string } | null> {
  const lower = email.toLowerCase();
  if (lower === meEmail.toLowerCase()) return { email: lower, name: meName };
  const members = await companyMembers(companyId);
  const hit = members.find((m) => m.email.toLowerCase() === lower);
  return hit ? { email: lower, name: hit.name } : null;
}

/** Putzpläne der Firma — füllt vorher die kommenden Einsätze auf. */
export async function GET() {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  await materializeCompanyPlans(ctx.company.id);
  const plans = await listPlans(ctx.company.id);
  const today = todayStr();
  const tasks = (await listJson<Task>("tmax/tasks/")).filter((t) => t.companyId === ctx.company.id);
  const upcoming = new Map<string, number>();
  for (const t of tasks) {
    if (t.planId && t.date >= today) upcoming.set(t.planId, (upcoming.get(t.planId) || 0) + 1);
  }
  return NextResponse.json({
    plans: plans.map((p) => ({ ...p, upcoming: upcoming.get(p.id) || 0 })),
  });
}

/** Putzplan anlegen — erzeugt sofort die kommenden Einsätze + Aufgaben. */
export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  const body = await req.json().catch(() => ({}));

  const site = (company.sites || []).find((s) => s.id === String(body.siteId || ""));
  if (!site) return NextResponse.json({ error: "Bitte ein Objekt auswählen." }, { status: 400 });
  const assignee = await resolveAssignee(
    company.id,
    me.email,
    me.name,
    String(body.assigneeEmail || ""),
  );
  if (!assignee) {
    return NextResponse.json({ error: "Die Person gehört nicht zu deiner Firma." }, { status: 404 });
  }
  const weekdays = cleanWeekdays(body.weekdays);
  const startTime = cleanTime(body.startTime);
  const areas = cleanAreas(body.areas);
  if (weekdays.length === 0 || !startTime || !areas) {
    return NextResponse.json(
      { error: "Wochentage, Startzeit und mindestens ein Bereich werden gebraucht." },
      { status: 400 },
    );
  }
  const startsOn = cleanDate(body.startsOn) || todayStr();
  const endsOn = cleanDate(body.endsOn);
  if (endsOn && endsOn < startsOn) {
    return NextResponse.json({ error: "Das Enddatum liegt vor dem Start." }, { status: 400 });
  }
  const now = new Date().toISOString();
  const plan: CleaningPlan = {
    id: randomUUID(),
    companyId: company.id,
    siteId: site.id,
    siteName: site.name,
    title: cleanText(body.title, 120) || `Reinigung ${site.name}`,
    weekdays,
    startTime,
    endTime: cleanTime(body.endTime),
    assigneeEmail: assignee.email,
    assigneeName: assignee.name,
    areas,
    note: cleanText(body.note, 300),
    active: true,
    startsOn,
    endsOn,
    createdBy: me.email.toLowerCase(),
    createdAt: now,
    updatedAt: now,
  };
  await putJson(planPath(company.id, plan.id), plan);
  const { created } = await materializePlan(plan);
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: assignee.email,
    action: "plan.create",
    summary: `Putzplan angelegt: „${plan.title}" · ${site.name} · ${planDaysLabel(weekdays)} · ${startTime} Uhr · ${assignee.name} · ${created} Einsätze erzeugt`,
  });
  if (assignee.email !== me.email.toLowerCase()) {
    await notifyUser({
      userEmail: assignee.email,
      companyId: company.id,
      kind: "assignment",
      title: "Neuer Putzplan für dich",
      body: `„${plan.title}" · ${site.name} · ${planDaysLabel(weekdays)} ab ${startTime} Uhr — deine kommenden Einsätze stehen unter „Heute".`,
    });
  }
  return NextResponse.json({ plan, created }, { status: 201 });
}

/** Aktionen: update · toggle (aktiv/pausiert) · delete. */
export async function PATCH(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const id = String(body.id || "");
  const plan = id ? await getJson<CleaningPlan>(planPath(company.id, id)) : null;
  if (!plan) return NextResponse.json({ error: "Putzplan nicht gefunden." }, { status: 404 });

  if (action === "delete") {
    await removeFutureOccurrences(plan);
    await deleteJson(planPath(company.id, plan.id));
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: plan.assigneeEmail,
      action: "plan.delete",
      summary: `Putzplan gelöscht: „${plan.title}" · ${plan.siteName}`,
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "toggle") {
    const active = body.active === true;
    if (active === plan.active) return NextResponse.json({ plan });
    const updated: CleaningPlan = { ...plan, active, updatedAt: new Date().toISOString() };
    if (!active) await removeFutureOccurrences(plan);
    await putJson(planPath(company.id, plan.id), updated);
    if (active) await materializePlan(updated);
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: plan.assigneeEmail,
      action: active ? "plan.activate" : "plan.pause",
      summary: `Putzplan ${active ? "aktiviert" : "pausiert"}: „${plan.title}" · ${plan.siteName}`,
    });
    return NextResponse.json({ plan: updated });
  }

  if (action === "update") {
    const next: CleaningPlan = { ...plan };
    const title = cleanText(body.title, 120);
    if (title) next.title = title;
    if (body.siteId !== undefined) {
      const site = (company.sites || []).find((s) => s.id === String(body.siteId || ""));
      if (!site) return NextResponse.json({ error: "Bitte ein Objekt auswählen." }, { status: 400 });
      next.siteId = site.id;
      next.siteName = site.name;
    }
    if (body.weekdays !== undefined) {
      const weekdays = cleanWeekdays(body.weekdays);
      if (weekdays.length === 0) {
        return NextResponse.json({ error: "Mindestens ein Wochentag wird gebraucht." }, { status: 400 });
      }
      next.weekdays = weekdays;
    }
    if (body.startTime !== undefined) {
      const startTime = cleanTime(body.startTime);
      if (!startTime) return NextResponse.json({ error: "Startzeit fehlt." }, { status: 400 });
      next.startTime = startTime;
    }
    if (body.endTime !== undefined) {
      next.endTime = body.endTime === null ? undefined : cleanTime(body.endTime);
    }
    if (body.assigneeEmail !== undefined) {
      const assignee = await resolveAssignee(company.id, me.email, me.name, String(body.assigneeEmail || ""));
      if (!assignee) {
        return NextResponse.json({ error: "Die Person gehört nicht zu deiner Firma." }, { status: 404 });
      }
      next.assigneeEmail = assignee.email;
      next.assigneeName = assignee.name;
    }
    if (body.areas !== undefined) {
      const areas = cleanAreas(body.areas);
      if (!areas) return NextResponse.json({ error: "Mindestens ein Bereich wird gebraucht." }, { status: 400 });
      next.areas = areas;
    }
    if (body.note !== undefined) {
      next.note = typeof body.note === "string" && !body.note.trim() ? undefined : cleanText(body.note, 300);
    }
    if (body.startsOn !== undefined) {
      const startsOn = cleanDate(body.startsOn);
      if (startsOn) next.startsOn = startsOn;
    }
    if (body.endsOn !== undefined) {
      next.endsOn = body.endsOn === null ? undefined : cleanDate(body.endsOn);
    }
    if (next.endsOn && next.endsOn < next.startsOn) {
      return NextResponse.json({ error: "Das Enddatum liegt vor dem Start." }, { status: 400 });
    }
    next.updatedAt = new Date().toISOString();
    // Alte Zukunft entfernen (mit dem ALTEN Plan — wichtig bei Personenwechsel),
    // dann mit dem neuen Stand neu erzeugen.
    await removeFutureOccurrences(plan);
    await putJson(planPath(company.id, plan.id), next);
    const { created } = await materializePlan(next);
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: next.assigneeEmail,
      action: "plan.update",
      summary: `Putzplan geändert: „${next.title}" · ${next.siteName} · ${planDaysLabel(next.weekdays)} · ${next.startTime} Uhr · ${next.assigneeName}`,
    });
    return NextResponse.json({ plan: next, created });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
