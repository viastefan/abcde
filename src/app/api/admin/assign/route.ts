import { belongsTo } from "@/lib/workdata";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyMembers, adminCompanyOf } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { hintLines, loadPerson, planHints, planningSettings, type PlanHint } from "@/lib/assignment";
import { currentUser } from "@/lib/session";
import { dayDe } from "@/lib/shift-request";
import { listSites } from "@/lib/sites";
import { deleteJson, getJson, putJson } from "@/lib/store";
import type { Company, Contract, ScheduleEntry, StoredUser } from "@/lib/types";

const schedulePath = (email: string, id: string) =>
  `tmax/schedule/${encodeURIComponent(email.toLowerCase())}/${id}.json`;
const contractPath = (email: string, id: string) =>
  `tmax/contracts/${encodeURIComponent(email.toLowerCase())}/${id}.json`;

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}
function cleanDate(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}
function cleanTime(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : undefined;
}

/** Wer plant für wen: nur die Leitung, nur Leute der eigenen Firma, nie Auftraggeber. */
async function scope(forEmail: string): Promise<{ user: { email: string; name: string }; company: Company; target: StoredUser } | { error: NextResponse }> {
  const fail = (error: string, status: number) => ({ error: NextResponse.json({ error }, { status }) });
  const user = await currentUser();
  if (!user) return fail("Bitte melde dich neu an.", 401);
  if (user.role !== "lead") return fail("Das darf nur die Leitung.", 403);
  const known = forEmail ? await findUser(forEmail) : null;
  if (!known) return fail("Mitarbeiter nicht gefunden.", 404);
  const me = await findUser(user.email);
  const company = me ? await adminCompanyOf(me) : null;
  if (!company) return fail("Lege zuerst deine Firma an.", 400);
  if (forEmail === user.email.toLowerCase() || forEmail === company.ownerEmail.toLowerCase()) return { user, company, target: known };
  const target = (await companyMembers(company.id)).find((m) => m.email.toLowerCase() === forEmail);
  if (!target) return fail("Die Person gehört nicht zu deiner Firma.", 403);
  if (target.memberRole === "client") return fail("Das ist ein Auftraggeber. Einplanen kannst du nur dein Team.", 400);
  return { user, company, target };
}

const hintsFor = async (company: Company, target: StoredUser, slots: { date: string; startTime: string; endTime?: string }[], skipId?: string): Promise<PlanHint[]> =>
  planHints(await loadPerson(company.id, target), slots, planningSettings(company), skipId);

/** Antwort, wenn die App vor dem Speichern fragen will (`strict`) und die Leitung noch nicht zugestimmt hat. */
const askFirst = (hints: PlanHint[]) => NextResponse.json({ error: "Bitte prüfen, dann trotzdem einplanen.", reason: "check", hints, warnings: hintLines(hints) }, { status: 409 });

/**
 * Hinweise VOR dem Speichern (Prüfung 31.12.2026, 18.5 und 19.1): ?forEmail&startTime&endTime&dates=2027-01-04,… (&entryId beim Ändern).
 * Liest nur. Bewusst ein GET: ein Server ohne diesen Weg speichert dabei nichts.
 */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const ctx = await scope((q.get("forEmail") || "").trim().toLowerCase());
  if ("error" in ctx) return ctx.error;
  const startTime = cleanTime(q.get("startTime"));
  const endTime = cleanTime(q.get("endTime"));
  const dates = (q.get("dates") || "").split(",").map(cleanDate).filter((d): d is string => Boolean(d)).slice(0, 40);
  if (!startTime || !dates.length) return NextResponse.json({ error: "Startzeit und Tag werden gebraucht." }, { status: 400 });
  const hints = await hintsFor(ctx.company, ctx.target, dates.map((date) => ({ date, startTime, endTime })), q.get("entryId") || undefined);
  return NextResponse.json({ name: ctx.target.name, hints, warnings: hintLines(hints) });
}

/**
 * Admin legt für einen Mitarbeiter an: Schichtplan-Einträge (auch als Serie)
 * oder einen Vertrag. Landet direkt im Speicher des Mitarbeiters — er sieht
 * es in seiner eigenen Ansicht.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const kind = String(body.kind || "");
  const forEmail = String(body.forEmail || "").trim().toLowerCase();
  const ctx = await scope(forEmail);
  if ("error" in ctx) return ctx.error;
  const { user, company, target } = ctx;
  // Neue Apps fragen vor dem Speichern (`strict`) und schicken nach dem Ja `confirmed` mit. Ältere speichern wie bisher und zeigen die Hinweise danach.
  const ask = body.strict === true && body.confirmed !== true;
  const now = new Date().toISOString();

  if (kind === "schedule") {
    const startTime = cleanTime(body.startTime);
    const endTime = cleanTime(body.endTime);
    const title = cleanText(body.title, 120);
    const note = cleanText(body.note, 500);
    const dates = Array.isArray(body.dates) ? body.dates.map(cleanDate).filter(Boolean) : [];
    if (!startTime || !title || !dates.length) {
      return NextResponse.json({ error: "Startzeit, Titel und Termine werden gebraucht." }, { status: 400 });
    }
    if (dates.length > 40) {
      return NextResponse.json({ error: "Zu viele Termine auf einmal (max. 40)." }, { status: 400 });
    }
    if (endTime === startTime) return NextResponse.json({ error: "Start und Ende sind gleich." }, { status: 400 });
    // Ein Einsatz gehört zu einem Objekt (M32). Hat die Firma Objekte, gibt es keinen Einsatz ohne (Stefan, 30.12.2026, 19:26:
    // „ja" auf die Frage, ob der Server das ablehnen soll). Bei genau einem Objekt setzt der Server es selbst; ohne Objekte
    // in der Firma bleibt der Einsatz wie bisher frei.
    let label = cleanText(body.label, 80);
    if (!label) {
      const names = [...new Set([...(company.sites || []).map((x) => x.name), ...(await listSites(company.id)).map((x) => x.name)])];
      if (names.length === 1) label = names[0];
      else if (names.length > 1) return NextResponse.json({ error: "Für welches Objekt ist der Einsatz? Bitte wähle eines aus." }, { status: 400 });
    }
    const hints = await hintsFor(company, target, (dates as string[]).map((date) => ({ date, startTime, endTime })));
    if (ask && hints.length) return askFirst(hints);
    let created = 0;
    for (const date of dates as string[]) {
      const entry: ScheduleEntry = {
        id: randomUUID(),
        userEmail: forEmail,
        companyId: company.id,
        date,
        startTime,
        endTime,
        title,
        label,
        ...(note ? { note } : {}),
        assignedBy: user.email,
        createdAt: now,
      };
      await putJson(schedulePath(forEmail, entry.id), entry);
      created += 1;
    }
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: forEmail,
      action: "schedule.create",
      summary: `${created} ${created === 1 ? "Einsatz" : "Einsätze"} geplant: „${title}" · ${startTime}${endTime ? `–${endTime}` : ""} Uhr${label ? ` · ${label}` : ""}`,
    });
    if (forEmail !== user.email.toLowerCase()) {
      await notifyUser({
        userEmail: forEmail,
        companyId: company.id,
        kind: "assignment",
        plan: { date: dates[0], startTime, endTime, place: label || title, title, change: "neu", count: created },
        title: created === 1 ? "Neuer Einsatz für dich" : `${created} neue Einsätze für dich`,
        body: `„${title}" · ${startTime}${endTime ? `–${endTime}` : ""} Uhr · ${created === 1 ? dayDe(dates[0]) : `erster Termin ${dayDe(dates[0])}`}${label ? ` · ${label}` : ""} — geplant von ${user.name}.${note ? ` Besonderheiten: ${note}` : ""}`,
      });
    }
    return NextResponse.json({ created, warnings: hintLines(hints), hints }, { status: 201 });
  }

  if (kind === "schedule.update" || kind === "schedule.delete") {
    const entryId = String(body.entryId || "");
    if (!entryId) {
      return NextResponse.json({ error: "Einsatz fehlt." }, { status: 400 });
    }
    const existing = await getJson<ScheduleEntry>(schedulePath(forEmail, entryId));
    if (!existing) {
      return NextResponse.json({ error: "Einsatz nicht gefunden." }, { status: 404 });
    }
    if (!(await belongsTo(company.id, forEmail, existing))) return NextResponse.json({ error: "Einsatz nicht gefunden." }, { status: 404 });
    existing.companyId = company.id;
    if (kind === "schedule.delete") {
      await deleteJson(schedulePath(forEmail, entryId));
      await recordAudit({
        actorEmail: user.email,
        actorName: user.name,
        targetEmail: forEmail,
        action: "schedule.delete",
        summary: `Einsatz gestrichen: „${existing.title}" am ${existing.date} · ${existing.startTime}${existing.endTime ? `–${existing.endTime}` : ""} Uhr`,
      });
      if (forEmail !== user.email.toLowerCase()) {
        await notifyUser({
          userEmail: forEmail,
          companyId: company.id,
          kind: "assignment",
          plan: { date: existing.date, startTime: existing.startTime, endTime: existing.endTime, place: existing.label || existing.title, title: existing.title, change: "gestrichen" },
          title: "Einsatz gestrichen",
          body: `„${existing.title}" am ${dayDe(existing.date)} · ${existing.startTime}${existing.endTime ? `–${existing.endTime}` : ""} Uhr wurde von ${user.name} gestrichen.`,
        });
      }
      return NextResponse.json({ deleted: true });
    }
    const startTime = cleanTime(body.startTime);
    const endTime = cleanTime(body.endTime);
    const title = cleanText(body.title, 120) || existing.title;
    if (!startTime) {
      return NextResponse.json({ error: "Startzeit wird gebraucht." }, { status: 400 });
    }
    const updated: ScheduleEntry = {
      ...existing,
      startTime,
      endTime,
      title,
      label: body.label === undefined ? existing.label : cleanText(body.label, 80),
    };
    await putJson(schedulePath(forEmail, entryId), updated);
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: forEmail,
      action: "schedule.update",
      summary: `Einsatz geändert: „${title}" am ${existing.date} · neu ${startTime}${endTime ? `–${endTime}` : ""} Uhr (vorher ${existing.startTime}${existing.endTime ? `–${existing.endTime}` : ""} Uhr)`,
    });
    if (forEmail !== user.email.toLowerCase()) {
      await notifyUser({
        userEmail: forEmail,
        companyId: company.id,
        kind: "assignment",
        plan: { date: updated.date, startTime, endTime, place: updated.label || title, title, change: "geaendert" },
        ref: { type: "shift", id: entryId, email: forEmail },
        title: "Einsatz geändert",
        body: `„${title}" am ${dayDe(existing.date)}: neu ${startTime}${endTime ? `–${endTime}` : ""} Uhr (vorher ${existing.startTime}${existing.endTime ? `–${existing.endTime}` : ""} Uhr) — geändert von ${user.name}.`,
      });
    }
    return NextResponse.json({ entry: updated });
  }

  if (kind === "contract") {
    const client = cleanText(body.client, 120);
    const rateRaw = typeof body.hourlyRate === "string" ? Number(body.hourlyRate.replace(",", ".")) : body.hourlyRate;
    const hourlyRate =
      typeof rateRaw === "number" && Number.isFinite(rateRaw) && rateRaw > 0 && rateRaw <= 10000
        ? Math.round(rateRaw * 100) / 100
        : undefined;
    if (!client || hourlyRate === undefined) {
      return NextResponse.json({ error: "Kunde und Stundensatz werden gebraucht." }, { status: 400 });
    }
    const contract: Contract = {
      id: randomUUID(),
      userEmail: forEmail,
      client,
      hourlyRate,
      startDate: cleanDate(body.startDate),
      endDate: cleanDate(body.endDate),
      note: cleanText(body.note, 500),
      assignedBy: user.email,
      createdAt: now,
    };
    await putJson(contractPath(forEmail, contract.id), contract);
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: forEmail,
      action: "contract.create",
      summary: `Vertrag angelegt: ${client} · ${hourlyRate.toLocaleString("de-DE", { minimumFractionDigits: 2 })} €/Std.`,
    });
    return NextResponse.json({ contract }, { status: 201 });
  }

  return NextResponse.json({ error: "Unbekannte Art." }, { status: 400 });
}
