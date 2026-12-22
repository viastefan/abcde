import { randomUUID } from "crypto";
import { clientStop } from "@/lib/client-gate";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { correctionGrossMinutes, correctionPath, listCorrections } from "@/lib/corrections";
import { notifyUser } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import { listJson, putJson, updateJson } from "@/lib/store";
import { berlinToday, missingFromPlan, ruleCheck, toCheck } from "@/lib/correction-check";
import { decideCorrection, KI_ACTOR } from "@/lib/correction-decide";
import { judgeCorrectionReason } from "@/lib/ai/correction-reason";
import { schedulePrefix } from "@/lib/planning";
import { companyAutomations, type ScheduleEntry, type Shift } from "@/lib/types";
import type { TimeCorrection } from "@/lib/types";

const ownShifts = (email: string) => listJson<Shift>(`tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`);
const ownSchedule = (email: string) => listJson<ScheduleEntry>(schedulePrefix(email));

/**
 * Zeit-Nachtrag (Bündel 10): Arbeitskraft reicht eine vergessene Zeit
 * ein (Datum, Objekt, Start/Ende, Pausen-Dauer, kurzer Grund). Der
 * Antrag steht ausstehend in der Admin-Freigabe — eine Schicht
 * entsteht erst bei Freigabe (/api/admin/corrections).
 */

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

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  return { session, me, company };
}

/** Eigene Nachträge (Admins sehen zusätzlich alle der Firma). */
export async function GET() {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ company: null, corrections: [] });
  const all = await listCorrections(company.id);
  const corrections =
    me.role === "lead"
      ? all
      : all.filter((c) => c.userEmail.toLowerCase() === me.email.toLowerCase());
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
  const date = cleanDate(body.date);
  // Monats-Lock (Integrationsplan Phase 5): In einem abgeschlossenen
  // Monat wird nichts mehr verändert — Fehler laufen als Gegenbuchung
  // (neuer Nachtrag) im offenen Folgemonat.
  if (date) {
    const { isMonthLocked } = await import("@/lib/terms");
    if (await isMonthLocked(company.id, date.slice(0, 7))) {
      return NextResponse.json(
        {
          error:
            "Dieser Monat ist abgeschlossen (Monats-Lock). Korrekturen laufen als Gegenbuchung im Folgemonat — oder der Admin öffnet den Monat wieder.",
        },
        { status: 409 },
      );
    }
  }
  const startTime = cleanTime(body.startTime);
  const endTime = cleanTime(body.endTime);
  const reason = cleanText(body.reason, 200);
  if (!date || !startTime || !endTime) {
    return NextResponse.json({ error: "Datum, Start und Ende werden gebraucht." }, { status: 400 });
  }
  if (!reason) {
    return NextResponse.json({ error: "Bitte einen kurzen Grund angeben." }, { status: 400 });
  }
  if (date > localToday()) {
    return NextResponse.json({ error: "Ein Nachtrag liegt immer in der Vergangenheit." }, { status: 400 });
  }
  const gross = correctionGrossMinutes({ date, startTime, endTime });
  if (gross <= 0) {
    return NextResponse.json({ error: "Das Ende muss nach dem Start liegen." }, { status: 400 });
  }
  if (gross > 16 * 60) {
    return NextResponse.json({ error: "Die Zeit ist zu lang (max. 16 Stunden)." }, { status: 400 });
  }
  const breakRaw = typeof body.breakMinutes === "string" ? Number(body.breakMinutes) : body.breakMinutes;
  const breakMinutes =
    typeof breakRaw === "number" && Number.isFinite(breakRaw) && breakRaw >= 0
      ? Math.min(Math.round(breakRaw), gross)
      : 0;

  // Korrektur einer freigegebenen eigenen Schicht (Sicherheits-Runde):
  // nur auf eigene, freigegebene Schichten; die Kette zeigt immer auf
  // den jüngsten gültigen Stand.
  let correctsShiftId: string | undefined;
  if (typeof body.correctsShiftId === "string" && body.correctsShiftId) {
    const { listJson } = await import("@/lib/store");
    const { effectiveApproved } = await import("@/lib/approval");
    const own = await listJson<import("@/lib/types").Shift>(
      `tmax/shifts/${encodeURIComponent(me.email.toLowerCase())}/`,
    );
    const target = own.find((s) => s.id === body.correctsShiftId);
    if (!target || target.approval?.status !== "freigegeben") {
      return NextResponse.json({ error: "Diese Schicht ist nicht freigegeben — ändere sie direkt." }, { status: 400 });
    }
    const effective = effectiveApproved(own);
    const current = effective.find((s) => s.id === target.id || s.correctsShiftId === target.id);
    correctsShiftId = current?.correctsShiftId === target.id ? current.id : target.id;
  }

  const correction: TimeCorrection = {
    ...(correctsShiftId ? { correctsShiftId } : {}),
    id: randomUUID(),
    companyId: company.id,
    userEmail: me.email.toLowerCase(),
    userName: me.name,
    date,
    label: cleanText(body.label, 80),
    startTime,
    endTime,
    breakMinutes,
    reason,
    status: "ausstehend",
    createdAt: new Date().toISOString(),
  };
  await putJson(correctionPath(company.id, correction.id), correction);
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "correction.create",
    summary: `Zeit-Nachtrag eingereicht: ${date} ${startTime}–${endTime} Uhr${correction.label ? ` · ${correction.label}` : ""} — „${reason}"`,
  });

  // Prüfung: Regeln gerechnet, die KI liest nur den Grund (und nur, wenn
  // die Regeln schon passen — sonst entscheidet ohnehin die Leitung).
  const autoEnabled = companyAutomations(company).correctionAutoCheck;
  const [shifts, schedule, allCorr] = await Promise.all([ownShifts(me.email), ownSchedule(me.email), listCorrections(company.id)]);
  const rules = ruleCheck({
    correction,
    shifts,
    schedule,
    corrections: allCorr.filter((c) => c.userEmail.toLowerCase() === me.email.toLowerCase()),
    today: berlinToday(),
  });
  const ai =
    autoEnabled && rules.pass && me.aiConsentAt
      ? await judgeCorrectionReason({ companyId: company.id, reason, label: correction.label, date, startTime, endTime }).catch(() => null)
      : null;
  const check = toCheck(rules, ai, autoEnabled);
  const saved = (await updateJson<TimeCorrection>(correctionPath(company.id, correction.id), (cur) => (cur ? { ...cur, check } : undefined))) || {
    ...correction,
    check,
  };

  if (check.auto) {
    const decided = await decideCorrection({
      companyId: company.id,
      id: correction.id,
      decision: "freigegeben",
      note: check.planned ? `Passt zum Plan (${check.planned}).` : undefined,
      actor: KI_ACTOR,
    });
    if (decided.ok) {
      await recordAudit({
        actorEmail: KI_ACTOR.email,
        actorName: KI_ACTOR.name,
        targetEmail: me.email,
        action: "correction.decide",
        summary: `Zeit-Nachtrag von ${me.name} (${date} ${startTime}–${endTime} Uhr) von der KI freigegeben: ${check.reasons.join(" ")}`,
      });
      if (company.ownerEmail !== me.email.toLowerCase()) {
        await notifyUser({
          userEmail: company.ownerEmail,
          companyId: company.id,
          kind: "correction.decision",
          title: `Nachtrag von ${me.name} freigegeben`,
          body: `${date}: ${startTime}–${endTime} Uhr${correction.label ? `, ${correction.label}` : ""}. Die KI hat geprüft: ${check.reasons[0] || "passt zum Plan"}`,
        });
      }
      return NextResponse.json({ correction: { ...decided.correction, check }, outcome: "freigegeben" }, { status: 201 });
    }
  }

  if (company.ownerEmail !== me.email.toLowerCase()) {
    await notifyUser({
      userEmail: company.ownerEmail,
      companyId: company.id,
      kind: "correction.request",
      title: `Zeit-Nachtrag von ${me.name}`,
      body: `${date}: ${startTime}–${endTime} Uhr${correction.label ? ` · ${correction.label}` : ""} wartet auf deine Freigabe.${check.reasons[0] ? ` ${check.reasons[0]}` : ""}`,
    });
  }
  return NextResponse.json({ correction: saved, outcome: "pruefung" }, { status: 201 });
}
