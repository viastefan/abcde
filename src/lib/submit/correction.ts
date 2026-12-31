import { dayDe } from "@/lib/shift-request";
import { randomUUID } from "crypto";
import { recordAudit } from "@/lib/audit";
import { berlinToday, ruleCheck, toCheck } from "@/lib/correction-check";
import { decideCorrection, KI_ACTOR } from "@/lib/correction-decide";
import { correctionGrossMinutes, correctionPath, correctionRange, listCorrections } from "@/lib/corrections";
import { judgeCorrectionReason } from "@/lib/ai/correction-reason";
import { notifyUser } from "@/lib/notify";
import { schedulePrefix } from "@/lib/planning";
import { listJson, putJson, updateJson } from "@/lib/store";
import { companyAutomations, type Company, type ScheduleEntry, type Shift, type StoredUser, type TimeCorrection } from "@/lib/types";
import { cleanDate, cleanText, cleanTime, type Outcome } from "./shared";

const ownShifts = (email: string) => listJson<Shift>(`tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`);
const ownSchedule = (email: string) => listJson<ScheduleEntry>(schedulePrefix(email));

/** Zeit-Nachtrag einreichen: aus der App, über Nello und über die eigene KI (Konnektor) derselbe Weg. */
export async function submitCorrection(me: StoredUser, company: Company, body: Record<string, unknown>): Promise<Outcome> {
  const date = cleanDate(body.date);
  // Monats-Lock (Integrationsplan Phase 5): In einem abgeschlossenen
  // Monat wird nichts mehr verändert — Fehler laufen als Gegenbuchung
  // (neuer Nachtrag) im offenen Folgemonat.
  if (date) {
    const { isMonthLocked } = await import("@/lib/terms");
    if (await isMonthLocked(company.id, date.slice(0, 7))) {
      return { status: 409, data: {
          error:
            "Dieser Monat ist abgeschlossen (Monats-Lock). Korrekturen laufen als Gegenbuchung im Folgemonat — oder der Admin öffnet den Monat wieder.",
        } };
    }
  }
  const startTime = cleanTime(body.startTime);
  const endTime = cleanTime(body.endTime);
  const reason = cleanText(body.reason, 200);
  if (!date || !startTime || !endTime) {
    return { status: 400, data: { error: "Datum, Start und Ende werden gebraucht." } };
  }
  if (!reason) {
    return { status: 400, data: { error: "Bitte einen kurzen Grund angeben." } };
  }
  if (date > berlinToday()) {
    return { status: 400, data: { error: "Ein Nachtrag liegt immer in der Vergangenheit." } };
  }
  const gross = correctionGrossMinutes({ date, startTime, endTime });
  if (gross <= 0) {
    return { status: 400, data: { error: "Das Ende muss nach dem Start liegen." } };
  }
  // Heute, aber erst später: diese Zeit ist noch nicht gearbeitet.
  if (Date.parse(correctionRange({ date, startTime, endTime }).endAt) > Date.now() + 60_000) {
    return { status: 400, data: { error: "Das Ende liegt in der Zukunft." } };
  }
  if (gross > 16 * 60) {
    return { status: 400, data: { error: "Die Zeit ist zu lang (max. 16 Stunden)." } };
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
      return { status: 400, data: { error: "Diese Schicht ist nicht freigegeben — ändere sie direkt." } };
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
          body: `${dayDe(date)}: ${startTime}–${endTime} Uhr${correction.label ? `, ${correction.label}` : ""}. Die KI hat geprüft: ${check.reasons[0] || "passt zum Plan"}`,
        });
      }
      return { status: 201, data: { correction: { ...decided.correction, check }, outcome: "freigegeben" } };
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
  return { status: 201, data: { correction: saved, outcome: "pruefung" } };
}
