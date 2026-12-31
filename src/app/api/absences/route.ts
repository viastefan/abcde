import { regionOf } from "@/lib/region-server";
import { clientStop } from "@/lib/client-gate";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser, saveUser } from "@/lib/auth";
import { companyMembers, companyOfUser, findMember, saveCompanySickNote } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { absencePath, listAbsences } from "@/lib/planning";
import { createAbsence } from "@/lib/shift-request";
import { removeAbsenceOccurrences } from "@/lib/plans";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, putJson } from "@/lib/store";
import {
  companyWorkdays,
  eachDate,
  vacationEntitlement,
  ABSENCE_LABELS,
  type Absence,
  type AbsenceKind,
  type Company,
  type StoredUser,
} from "@/lib/types";
import { holidaysOf } from "@/lib/holidays";
import { berlinDateStr } from "@/lib/planist";
import { saveTerms, termsFor } from "@/lib/terms";
import { ownWorkdays, vacationDates, vacationFor, type Vacation } from "@/lib/vacation";
import { entriesAt } from "@/lib/workdata";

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

/** Konto einer Person mit ihrem Vertrag (lib/vacation.ts), ohne `year` für das laufende Jahr. */
async function accountOf(all: Absence[], user: StoredUser, company: Company, year?: number): Promise<Vacation> {
  const today = berlinDateStr(new Date());
  // Für ein kommendes Jahr zählt der Vertrag, der an dessen erstem Tag gilt.
  const at = year && year > Number(today.slice(0, 4)) ? `${year}-01-01` : today;
  return vacationFor({ absences: all, user, companyWorkdays: companyWorkdays(company), region: regionOf(company), terms: await termsFor(company.id, user.email, at).catch(() => null), today, year });
}

async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  return { session, me, company };
}

/** Vor dem Senden: was kostet der Zeitraum, was bleibt, was fällt hinein? */
async function preview(me: StoredUser, company: Company, kind: AbsenceKind, from: string, to: string) {
  const region = regionOf(company);
  const all = await listAbsences(company.id);
  const terms = await termsFor(company.id, me.email, from).catch(() => null);
  const days = vacationDates({ from, to }, ownWorkdays(companyWorkdays(company), terms), region);
  // Jeder Tag geht vom Konto seines Jahres ab: Urlaub im Januar kostet nichts vom alten Jahr.
  // Reicht der Zeitraum über Silvester, zählt das Jahr, in dem weniger übrig bleibt.
  const leftIn = async (year: number) => {
    const account = await accountOf(all, me, company, year);
    return account.remaining - account.pendingDays - days.filter((d) => d.startsWith(String(year))).length;
  };
  const years = [...new Set([from, to].map((d) => Number(d.slice(0, 4))))];
  const mine = me.email.toLowerCase();
  const off = new Set(all.filter((a) => a.status === "genehmigt" && a.userEmail.toLowerCase() !== mine && a.from <= to && a.to >= from).map((a) => a.userEmail.toLowerCase()));
  return {
    days: days.length,
    holidays: eachDate(from, to).map((d) => holidaysOf(Number(d.slice(0, 4)), region).get(d)).filter((n): n is string => Boolean(n)),
    left: kind === "urlaub" ? Math.min(...(await Promise.all(years.map(leftIn)))) : undefined,
    shifts: (await entriesAt(company.id, mine)).filter((e) => e.date >= from && e.date <= to).length,
    othersOff: off.size,
    overlap: all.some((a) => a.userEmail.toLowerCase() === mine && a.status !== "abgelehnt" && a.from <= to && a.to >= from),
  };
}

/** Eigene Abwesenheiten + Urlaubskonto; Admins sehen zusätzlich alle der Firma + Konten der Mitglieder. */
export async function GET(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  const q = new URL(req.url).searchParams;
  const from = cleanDate(q.get("from"));
  const to = cleanDate(q.get("to")) || from;
  if (company && from && to && to >= from) return NextResponse.json({ preview: await preview(me, company, cleanKind(q.get("kind")) || "urlaub", from, to) });
  if (!company) {
    return NextResponse.json({
      company: null,
      absences: [],
      vacation: { entitlement: vacationEntitlement(me), approvedDays: 0, pendingDays: 0, remaining: vacationEntitlement(me) },
      balances: [],
    });
  }
  const all = await listAbsences(company.id);
  const isLead = me.role === "lead";
  const absences = isLead ? all : all.filter((a) => a.userEmail.toLowerCase() === me.email.toLowerCase());
  let balances: (Vacation & { email: string; name: string; avatarUrl?: string })[] = [];
  if (isLead) {
    const members = await companyMembers(company.id);
    const people = [me, ...members.filter((m) => m.email.toLowerCase() !== me.email.toLowerCase())];
    balances = await Promise.all(people.filter((p) => p.memberRole !== "client").map(async (p) => ({ email: p.email, name: p.name, avatarUrl: p.avatarUrl, ...(await accountOf(all, p, company)) })));
  }
  return NextResponse.json({
    company: { id: company.id, name: company.name },
    sickNoteFromDay: company.sickNoteFromDay || 0,
    me: { email: me.email, name: me.name, role: me.role },
    absences,
    vacation: await accountOf(all, me, company),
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
  // Auftraggeber gehören nicht zum Team (lib/client-gate).
  const stop = clientStop(me, company);
  if (stop) return stop;
  const body = await req.json().catch(() => ({}));
  const kind = cleanKind(body.kind);
  const from = cleanDate(body.from);
  const to = cleanDate(body.to) || from;
  if (!kind || !from || !to || to < from) {
    return NextResponse.json({ error: "Art und Zeitraum (von ≤ bis) werden gebraucht." }, { status: 400 });
  }
  const absence = await createAbsence({ me, company, kind, from, to, note: cleanText(body.note, 300) });
  return NextResponse.json({ absence }, { status: 201 });
}

/** Aktionen: entscheiden (Admin), zurückziehen (eigener, offener Antrag), Urlaubsanspruch setzen (Admin). */
export async function PATCH(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  if (action === "sickNote") {
    if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    const day = Number(body.fromDay);
    if (!Number.isInteger(day) || day < 0 || day > 14) return NextResponse.json({ error: "Wähle Aus oder einen Tag von 1 bis 14." }, { status: 400 });
    const saved = await saveCompanySickNote(company, day);
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: me.email,
      action: "absence.sickNote",
      summary: day ? `Krankenschein wird verlangt ab dem ${day}. Krankheitstag` : "Krankenschein wird nicht mehr verlangt",
    });
    return NextResponse.json({ ok: true, sickNoteFromDay: saved.sickNoteFromDay || 0 });
  }

  if (action === "vacationDays") {
    if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    const email = String(body.email || "").trim().toLowerCase();
    const days = typeof body.days === "number" ? body.days : Number(body.days);
    if (!email || !Number.isFinite(days) || days < 0 || days > 366) {
      return NextResponse.json({ error: "Mitarbeiter und Tage (0–366) werden gebraucht." }, { status: 400 });
    }
    const target = email === company.ownerEmail.toLowerCase() ? await findUser(email) : await findMember(email, company.id);
    // Nur Mitglieder der EIGENEN Firma (Sicherheits-Prüfung, 13.12.2026):
    // vorher liess sich jedes Konto jeder Firma ändern.
    if (!target) return NextResponse.json({ error: "Mitarbeiter nicht gefunden." }, { status: 404 });
    if (body.carry === true) target.vacationCarry = { year: Number(berlinDateStr(new Date()).slice(0, 4)), days: Math.round(days) };
    else target.vacationDays = Math.round(days);
    await saveUser(target);
    // Steht im Vertragsstand der Person eine andere Zahl, zieht sie mit. Sonst bliebe die neue Angabe ohne Wirkung.
    if (body.carry !== true) {
      const terms = await termsFor(company.id, email, berlinDateStr(new Date())).catch(() => null);
      if (terms && terms.vacationDays !== target.vacationDays) await saveTerms({ ...terms, vacationDays: Math.round(days) });
    }
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: email,
      action: "absence.vacationDays",
      summary: `${body.carry === true ? "Resturlaub übernommen" : "Urlaubsanspruch gesetzt"}: ${Math.round(days)} Tage für ${target.name}`,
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

  // „Wieder fit": die eigene Krankmeldung endet früher, der Plan springt zurück.
  if (action === "back") {
    if (absence.userEmail.toLowerCase() !== me.email.toLowerCase() || absence.kind !== "krank" || absence.status === "abgelehnt") return NextResponse.json({ error: "Das geht nur bei deiner eigenen Krankmeldung." }, { status: 403 });
    const last = cleanDate(body.lastDay);
    if (!last || last >= absence.to) return NextResponse.json({ error: "Wähle den letzten kranken Tag." }, { status: 400 });
    const { backToWork } = await import("@/lib/autopilot");
    return NextResponse.json({ absence: await backToWork(company, absence, last, me) });
  }

  if (action === "decide") {
    if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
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
      // Krank: erst Ersatz suchen (lib/autopilot), die Einsätze bleiben stehen, bis
      // sie besetzt sind. Sonst nehmen wir die Putzplan-Einsätze aus dem Plan.
      const { handleSick, listEvents } = await import("@/lib/autopilot");
      if (updated.kind === "krank") await handleSick(company, updated).catch(() => null);
      const covered = updated.kind === "krank" && (await listEvents(company.id)).some((e) => e.absenceId === updated.id);
      if (!covered) await removeAbsenceOccurrences(company.id, absence.userEmail, absence.from, absence.to).catch(() => undefined);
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

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
