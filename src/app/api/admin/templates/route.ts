import { spanDe } from "@/lib/shift-request";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { hintLines, loadPerson, planHints, planningSettings } from "@/lib/assignment";
import {
  listTemplates,
  schedulePath,
  templatePath,
} from "@/lib/planning";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, putJson } from "@/lib/store";
import { eachDate, weekdayOf, type ScheduleEntry, type ShiftTemplate } from "@/lib/types";

function cleanTime(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : undefined;
}
function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}
function cleanDate(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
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

/** Vorlagen der Firma. */
export async function GET() {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const templates = await listTemplates(ctx.company.id);
  return NextResponse.json({ templates });
}

/** Vorlage anlegen. */
export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  const body = await req.json().catch(() => ({}));
  const title = cleanText(body.title, 120);
  const startTime = cleanTime(body.startTime);
  const endTime = cleanTime(body.endTime);
  const rawDays: unknown[] = Array.isArray(body.weekdays) ? body.weekdays : [];
  const weekdays: number[] = [
    ...new Set(rawDays.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)),
  ].sort((a, b) => a - b);
  if (!title || !startTime || weekdays.length === 0) {
    return NextResponse.json({ error: "Titel, Startzeit und mindestens ein Wochentag werden gebraucht." }, { status: 400 });
  }
  const template: ShiftTemplate = {
    id: randomUUID(),
    companyId: company.id,
    title,
    label: cleanText(body.label, 80),
    startTime,
    endTime,
    weekdays,
    createdBy: me.email,
    createdAt: new Date().toISOString(),
  };
  await putJson(templatePath(company.id, template.id), template);
  return NextResponse.json({ template }, { status: 201 });
}

/** Aktionen: apply (Vorlage auf Zeitraum anwenden) + delete. */
export async function PATCH(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const templateId = String(body.templateId || "");
  const template = templateId ? await getJson<ShiftTemplate>(templatePath(company.id, templateId)) : null;
  if (!template) return NextResponse.json({ error: "Vorlage nicht gefunden." }, { status: 404 });

  if (action === "delete") {
    await deleteJson(templatePath(company.id, templateId));
    return NextResponse.json({ ok: true });
  }

  if (action === "apply") {
    const forEmail = String(body.forEmail || "").trim().toLowerCase();
    const from = cleanDate(body.from);
    const to = cleanDate(body.to) || from;
    if (!forEmail || !from || !to || to < from) {
      return NextResponse.json({ error: "Mitarbeiter und Zeitraum (von ≤ bis) werden gebraucht." }, { status: 400 });
    }
    const members = await companyMembers(company.id);
    const target = members.find((m) => m.email.toLowerCase() === forEmail) || (forEmail === me.email.toLowerCase() ? me : null);
    if (!target) return NextResponse.json({ error: "Die Person gehört nicht zu deiner Firma." }, { status: 403 });
    const dates = eachDate(from, to).filter((d) => template.weekdays.includes(weekdayOf(d)));
    if (dates.length === 0) {
      return NextResponse.json({ error: "Im Zeitraum liegt kein Tag der Vorlage." }, { status: 400 });
    }
    if (dates.length > 60) {
      return NextResponse.json({ error: "Bitte höchstens 60 Einsätze pro Anwendung planen." }, { status: 400 });
    }
    if (target.memberRole === "client") return NextResponse.json({ error: "Das ist ein Auftraggeber. Einplanen kannst du nur dein Team." }, { status: 400 });
    const hints = planHints(await loadPerson(company.id, target), dates.map((date) => ({ date, startTime: template.startTime, endTime: template.endTime })), planningSettings(company));
    let created = 0;
    for (const date of dates) {
      const entry: ScheduleEntry = {
        id: randomUUID(),
        userEmail: forEmail,
        companyId: company.id,
        date,
        startTime: template.startTime,
        endTime: template.endTime,
        title: template.title,
        label: template.label,
        assignedBy: me.email,
        createdAt: new Date().toISOString(),
      };
      await putJson(schedulePath(forEmail, entry.id), entry);
      created += 1;
    }
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: forEmail,
      action: "template.apply",
      summary: `Vorlage „${template.title}" angewendet: ${created} Einsätze für ${target.name} (${from} bis ${to})`,
    });
    if (forEmail !== me.email.toLowerCase()) {
      await notifyUser({
        userEmail: forEmail,
        companyId: company.id,
        kind: "assignment",
        title: created === 1 ? "Neuer Einsatz für dich" : `${created} neue Einsätze für dich`,
        body: `Aus der Vorlage „${template.title}" · ${template.startTime}${template.endTime ? `–${template.endTime}` : ""} Uhr · ${spanDe(from, to)} — geplant von ${me.name}.`,
      });
    }
    return NextResponse.json({ created, warnings: hintLines(hints), hints }, { status: 201 });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
