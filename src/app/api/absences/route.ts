import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser, saveUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { absencePath, listAbsences } from "@/lib/planning";
import { removeAbsenceOccurrences } from "@/lib/plans";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, putJson } from "@/lib/store";
import {
  absenceWorkdays,
  companyWorkdays,
  vacationEntitlement,
  ABSENCE_LABELS,
  type Absence,
  type AbsenceKind,
  type StoredUser,
} from "@/lib/types";

function cleanDate(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}
function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}
function cleanKind(value: unknown): AbsenceKind | undefined {
  return value === "urlaub" || value === "krank" || value === "sonstiges" ? value : undefined;
}

type Balance = { entitlement: number; approvedDays: number; pendingDays: number; remaining: number };

function balanceFor(absences: Absence[], user: StoredUser, workdays: number[]): Balance {
  const mine = absences.filter((a) => a.userEmail.toLowerCase() === user.email.toLowerCase() && a.kind === "urlaub");
  const approvedDays = mine
    .filter((a) => a.status === "genehmigt")
    .reduce((sum, a) => sum + absenceWorkdays(a, workdays), 0);
  const pendingDays = mine
    .filter((a) => a.status === "beantragt")
    .reduce((sum, a) => sum + absenceWorkdays(a, workdays), 0);
  const entitlement = vacationEntitlement(user);
  return { entitlement, approvedDays, pendingDays, remaining: entitlement - approvedDays };
}

async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 }) };
  const company = await companyOfUser(me);
  return { session, me, company };
}

/** Eigene Abwesenheiten + Urlaubskonto; Admins sehen zusätzlich alle der Firma + Konten der Mitglieder. */
export async function GET() {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) {
    return NextResponse.json({
      company: null,
      absences: [],
      vacation: { entitlement: vacationEntitlement(me), approvedDays: 0, pendingDays: 0, remaining: vacationEntitlement(me) },
      balances: [],
    });
  }
  const workdays = companyWorkdays(company);
  const all = await listAbsences(company.id);
  const isLead = me.role === "lead";
  const absences = isLead ? all : all.filter((a) => a.userEmail.toLowerCase() === me.email.toLowerCase());
  let balances: (Balance & { email: string; name: string })[] = [];
  if (isLead) {
    const members = await companyMembers(company.id);
    const people = [me, ...members.filter((m) => m.email.toLowerCase() !== me.email.toLowerCase())];
    balances = people.map((p) => ({ email: p.email, name: p.name, ...balanceFor(all, p, workdays) }));
  }
  return NextResponse.json({
    company: { id: company.id, name: company.name },
    me: { email: me.email, name: me.name, role: me.role },
    absences,
    vacation: balanceFor(all, me, workdays),
    balances,
  });
}

/** Abwesenheit beantragen (Urlaub / Krank / Sonstiges). */
export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) {
    return NextResponse.json({ error: "Abwesenheiten laufen über deine Firma — tritt zuerst einer bei oder lege eine an." }, { status: 400 });
  }
  const body = await req.json().catch(() => ({}));
  const kind = cleanKind(body.kind);
  const from = cleanDate(body.from);
  const to = cleanDate(body.to) || from;
  if (!kind || !from || !to || to < from) {
    return NextResponse.json({ error: "Art und Zeitraum (von ≤ bis) werden gebraucht." }, { status: 400 });
  }
  const absence: Absence = {
    id: randomUUID(),
    companyId: company.id,
    userEmail: me.email.toLowerCase(),
    userName: me.name,
    kind,
    from,
    to,
    note: cleanText(body.note, 300),
    status: "beantragt",
    createdAt: new Date().toISOString(),
  };
  await putJson(absencePath(company.id, absence.id), absence);
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "absence.create",
    summary: `Abwesenheit beantragt: ${ABSENCE_LABELS[kind]} · ${from} bis ${to}`,
  });
  if (company.ownerEmail !== me.email.toLowerCase()) {
    await notifyUser({
      userEmail: company.ownerEmail,
      companyId: company.id,
      kind: "absence.request",
      title: `Abwesenheits-Antrag von ${me.name}`,
      body: `${ABSENCE_LABELS[kind]} · ${from} bis ${to}${absence.note ? ` · „${absence.note}"` : ""} — wartet auf deine Entscheidung.`,
    });
  }
  return NextResponse.json({ absence }, { status: 201 });
}

/** Aktionen: entscheiden (Admin), zurückziehen (eigener, offener Antrag), Urlaubsanspruch setzen (Admin). */
export async function PATCH(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Keine Firma gefunden." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  if (action === "vacationDays") {
    if (me.role !== "lead") return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });
    const email = String(body.email || "").trim().toLowerCase();
    const days = typeof body.days === "number" ? body.days : Number(body.days);
    if (!email || !Number.isFinite(days) || days < 0 || days > 366) {
      return NextResponse.json({ error: "Mitarbeiter und Tage (0–366) werden gebraucht." }, { status: 400 });
    }
    const target = await findUser(email);
    // Nur Mitglieder der EIGENEN Firma (Sicherheits-Prüfung, 13.12.2026):
    // vorher liess sich jedes Konto jeder Firma ändern.
    const inCompany =
      target && (target.companyId === company.id || target.email === company.ownerEmail.toLowerCase());
    if (!target || !inCompany) return NextResponse.json({ error: "Mitarbeiter nicht gefunden." }, { status: 404 });
    target.vacationDays = Math.round(days);
    await saveUser(target);
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: email,
      action: "absence.vacationDays",
      summary: `Urlaubsanspruch gesetzt: ${Math.round(days)} Tage für ${target.name}`,
    });
    return NextResponse.json({ ok: true, vacationDays: target.vacationDays });
  }

  const id = String(body.id || "");
  if (!id) return NextResponse.json({ error: "Antrag fehlt." }, { status: 400 });
  const absence = await getJson<Absence>(absencePath(company.id, id));
  if (!absence) return NextResponse.json({ error: "Antrag nicht gefunden." }, { status: 404 });

  if (action === "cancel") {
    if (absence.userEmail.toLowerCase() !== me.email.toLowerCase()) {
      return NextResponse.json({ error: "Das ist nicht dein Antrag." }, { status: 403 });
    }
    if (absence.status !== "beantragt") {
      return NextResponse.json({ error: "Nur offene Anträge lassen sich zurückziehen." }, { status: 400 });
    }
    await deleteJson(absencePath(company.id, id));
    return NextResponse.json({ ok: true });
  }

  if (action === "decide") {
    if (me.role !== "lead") return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });
    const decision = body.decision === "genehmigt" || body.decision === "abgelehnt" ? body.decision : undefined;
    if (!decision) return NextResponse.json({ error: "Entscheidung fehlt." }, { status: 400 });
    if (absence.status !== "beantragt") {
      return NextResponse.json({ error: "Dieser Antrag ist bereits entschieden." }, { status: 400 });
    }
    const updated: Absence = {
      ...absence,
      status: decision,
      decidedBy: me.email,
      decidedAt: new Date().toISOString(),
    };
    await putJson(absencePath(company.id, id), updated);
    if (decision === "genehmigt") {
      // Putzplan-Vorkommen an den Abwesenheits-Tagen entfernen — die
      // Materialisierung erzeugt dort auch nichts Neues (lib/plans).
      await removeAbsenceOccurrences(company.id, absence.userEmail, absence.from, absence.to).catch(
        () => undefined,
      );
      // Krank-Ersatz (Integrationsplan Phase 3): Re-Solve NUR für die
      // betroffenen Einsätze — alles andere bleibt gepinnt. Im Ultra-
      // Plan (Stefan, 20:28 Uhr) wird der Ersatz danach AUTOMATISCH
      // eingeteilt: Der Nächste, der kann, wird gebucht + angeschrieben,
      // der Admin bekommt die Meldung (autoApplyRun). Sonst liegt der
      // Lauf in der Auto-Einteilung zur Bestätigung bereit.
      if (updated.kind === "krank") {
        const { createAbsenceRun, autoApplyRun } = await import("@/lib/assignment");
        const { hatAutoEinteilung } = await import("@/lib/tarif");
        const run = await createAbsenceRun(company, updated, me.email).catch(() => null);
        if (run && hatAutoEinteilung(company)) {
          await autoApplyRun({ company, runId: run.id, decidedBy: me.email }).catch(() => undefined);
        }
      }
    }
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: absence.userEmail,
      action: "absence.decide",
      summary: `Abwesenheit ${decision}: ${ABSENCE_LABELS[absence.kind]} von ${absence.userName} · ${absence.from} bis ${absence.to}`,
    });
    if (absence.userEmail.toLowerCase() !== me.email.toLowerCase()) {
      await notifyUser({
        userEmail: absence.userEmail,
        companyId: company.id,
        kind: "absence.decision",
        title: decision === "genehmigt" ? "Abwesenheit genehmigt" : "Abwesenheit abgelehnt",
        body: `${ABSENCE_LABELS[absence.kind]} · ${absence.from} bis ${absence.to} wurde von ${me.name} ${decision}.`,
      });
    }
    return NextResponse.json({ absence: updated });
  }

  return NextResponse.json({ error: "Unbekannte Aktion." }, { status: 400 });
}
