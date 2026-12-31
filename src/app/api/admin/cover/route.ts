import { belongsTo } from "@/lib/workdata";
import { NextResponse } from "next/server";
import { dayDe } from "@/lib/shift-request";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { confirmCover, coverSuggestions } from "@/lib/cover";
import { notifyUser } from "@/lib/notify";
import { listAbsences, schedulePath } from "@/lib/planning";
import { currentUser } from "@/lib/session";
import { getJson } from "@/lib/store";
import type { ScheduleEntry } from "@/lib/types";

/**
 * Vertretung bei Abwesenheit (Bündel 8):
 * GET ?absenceId= → betroffene Einsätze + gerankte Vorschläge.
 * POST {absenceId, entryId, taskId?, toEmail} → Übergabe mit einem Tipp:
 * Einsatz (+ Putzplan-Aufgabe) wandert, Vertretung wird benachrichtigt.
 */

async function adminContext() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  if (me.role !== "lead")
    return { error: NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 }) };
  const company = await companyOfUser(me);
  if (!company)
    return { error: NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 }) };
  return { me, company };
}

export async function GET(req: Request) {
  const ctx = await adminContext();
  if ("error" in ctx) return ctx.error;
  const absenceId = new URL(req.url).searchParams.get("absenceId") || "";
  const absences = await listAbsences(ctx.company.id);
  const absence = absences.find((a) => a.id === absenceId);
  if (!absence) return NextResponse.json({ error: "Abwesenheit nicht gefunden." }, { status: 404 });
  const occurrences = await coverSuggestions(ctx.company, ctx.me, absence);
  return NextResponse.json({
    absence,
    occurrences: occurrences.map((o) => ({
      entry: o.entry,
      taskId: o.taskId || null,
      planTitle: o.planTitle || null,
      siteName: o.siteName || null,
      suggestions: o.suggestions,
    })),
  });
}

export async function POST(req: Request) {
  const ctx = await adminContext();
  if ("error" in ctx) return ctx.error;
  const body = await req.json().catch(() => ({}));
  const absenceId = String(body.absenceId || "");
  const entryId = String(body.entryId || "");
  const taskId = body.taskId ? String(body.taskId) : undefined;
  const toEmail = String(body.toEmail || "").trim().toLowerCase();
  if (!absenceId || !entryId || !toEmail) {
    return NextResponse.json({ error: "Abwesenheit, Einsatz und Vertretung werden gebraucht." }, { status: 400 });
  }
  const absences = await listAbsences(ctx.company.id);
  const absence = absences.find((a) => a.id === absenceId);
  if (!absence) return NextResponse.json({ error: "Abwesenheit nicht gefunden." }, { status: 404 });
  const fromEmail = absence.userEmail.toLowerCase();
  if (toEmail === fromEmail) {
    return NextResponse.json({ error: "Die Vertretung ist eine andere Person." }, { status: 400 });
  }
  const members = await companyMembers(ctx.company.id);
  const people = [ctx.me, ...members];
  const from = people.find((p) => p.email.toLowerCase() === fromEmail);
  const to = people.find((p) => p.email.toLowerCase() === toEmail);
  if (!from || !to || (to.memberRole || "worker") === "client") {
    return NextResponse.json({ error: "Beide Personen müssen zum Team gehören." }, { status: 403 });
  }
  const entry = await getJson<ScheduleEntry>(schedulePath(fromEmail, entryId));
  if (!entry) return NextResponse.json({ error: "Einsatz nicht gefunden." }, { status: 404 });
  if (!(await belongsTo(ctx.company.id, fromEmail, entry))) return NextResponse.json({ error: "Einsatz nicht gefunden." }, { status: 404 });
  entry.companyId = ctx.company.id;

  const { entry: moved, taskMoved } = await confirmCover({ entry, taskId, toEmail, coverFrom: from.name });
  await recordAudit({
    actorEmail: ctx.me.email,
    actorName: ctx.me.name,
    targetEmail: toEmail,
    action: "cover.assign",
    summary: `Vertretung: „${entry.title}" am ${entry.date} von ${from.name} an ${to.name} übertragen (Abwesenheit ${absence.kind})`,
  });
  await notifyUser({
    userEmail: toEmail,
    companyId: ctx.company.id,
    kind: "cover.assigned",
    title: "Vertretung für dich",
    body: `„${entry.title}" am ${dayDe(entry.date)} · ${entry.startTime}${entry.endTime ? `–${entry.endTime}` : ""} Uhr — du vertrittst ${from.name}.`,
  });
  if (fromEmail !== ctx.me.email.toLowerCase()) {
    await notifyUser({
      userEmail: fromEmail,
      companyId: ctx.company.id,
      kind: "assignment",
      title: "Vertretung geregelt",
      body: `„${entry.title}" am ${dayDe(entry.date)} übernimmt ${to.name} für dich.`,
    });
  }
  return NextResponse.json({ entry: moved, taskMoved });
}
