/**
 * Einen Zeit-Nachtrag entscheiden — EIN Weg für die Leitung und für die
 * KI-Prüfung (13.12.2026). Erst wird der Antrag atomar entschieden, nur
 * wer die Entscheidung gewinnt, legt die Schicht an (kein Doppel durch
 * Doppelklick oder gleichzeitige Prüfung). Die Schicht ist „nachgetragen",
 * die Pause eine feste Größe, die Freigabe trägt Schnappschuss und
 * Prüfsumme wie jede andere freigegebene Schicht.
 */
import { dayDe } from "@/lib/shift-request";
import { randomUUID } from "crypto";
import { recordAudit } from "./audit";
import { notifyUser } from "./notify";
import { approvalSnapshot, shiftTimeDigest } from "./approval";
import { correctionPath, correctionRange } from "./corrections";
import { getJson, putJson, updateJson } from "./store";
import { companyById } from "./company";
import { recordDigest, recordProtocol } from "./protocol";
import { isMonthLocked } from "./terms";
import type { Shift, TimeCorrection } from "./types";
import { OWN_CASE_TEXT, ownCase } from "./wage-terms";

const shiftPath = (email: string, id: string) =>
  `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/${id}.json`;

export const KI_ACTOR = { email: "ki@schifta", name: "Stundello KI" } as const;

export type DecideResult =
  | { ok: true; correction: TimeCorrection; shiftId?: string }
  | { ok: false; status: number; error: string };

export async function decideCorrection(opts: {
  companyId: string;
  id: string;
  decision: "freigegeben" | "abgelehnt";
  note?: string;
  actor: { email: string; name: string };
}): Promise<DecideResult> {
  const { companyId, id, decision, note, actor } = opts;
  const correction = await getJson<TimeCorrection>(correctionPath(companyId, id));
  if (!correction) return { ok: false, status: 404, error: "Nachtrag nicht gefunden." };
  if (decision === "freigegeben" && actor.email.toLowerCase() === correction.userEmail.toLowerCase()) {
    const c = await companyById(companyId);
    if (c && ownCase(c, actor.email, correction.userEmail)) return { ok: false, status: 403, error: OWN_CASE_TEXT };
  }
  if (correction.status !== "ausstehend") return { ok: false, status: 409, error: "Dieser Nachtrag ist schon entschieden." };
  if (decision === "freigegeben" && (await isMonthLocked(companyId, correction.date.slice(0, 7)))) {
    return { ok: false, status: 409, error: "Der Monat ist abgerechnet und gesperrt." };
  }
  const now = new Date().toISOString();
  const shiftId = decision === "freigegeben" ? randomUUID() : undefined;
  const updated = await updateJson<TimeCorrection>(correctionPath(companyId, id), (cur) =>
    !cur || cur.status !== "ausstehend"
      ? undefined
      : { ...cur, status: decision, decidedBy: actor.email, decidedByName: actor.name, decidedAt: now, decisionNote: note, shiftId },
  );
  if (!updated || updated.decidedAt !== now || updated.shiftId !== shiftId) {
    return { ok: false, status: 409, error: "Dieser Nachtrag ist schon entschieden." };
  }
  if (decision === "freigegeben" && shiftId) {
    const range = correctionRange(correction);
    const shift: Shift = {
      id: shiftId,
      userEmail: correction.userEmail,
      companyId: companyId,
      status: "done",
      startAt: range.startAt,
      endAt: range.endAt,
      breaks: [],
      drives: [],
      label: correction.label,
      note: `Nachtrag: ${correction.reason}`,
      breakMinutesFixed: correction.breakMinutes > 0 ? correction.breakMinutes : undefined,
      lateEntry: true,
      correctionId: correction.id,
      ...(correction.correctsShiftId
        ? { correctsShiftId: correction.correctsShiftId, correctionReason: correction.reason, correctedBy: correction.userEmail }
        : {}),
      createdAt: now,
    };
    shift.approval = {
      status: "freigegeben",
      by: actor.email,
      byName: actor.name,
      at: now,
      digest: shiftTimeDigest(shift),
      snapshot: approvalSnapshot(shift),
    };
    await putJson(shiftPath(correction.userEmail, shift.id), shift);
    // Auch in die Prüfkette (31.12.2026, vorher nur im Änderungs-Log): eine spätere Änderung an der neuen Zeit fällt dort auf.
    await recordProtocol(companyId, {
      kind: "time.decide", actorEmail: actor.email, actorName: actor.name, refType: "shift", refId: shift.id, digest: recordDigest(shift),
      summary: `Zeit-Nachtrag freigegeben · ${correction.userName} · ${shift.startAt} bis ${shift.endAt}${shift.correctsShiftId ? ` · ersetzt Schicht ${shift.correctsShiftId}` : ""} · ${shift.approval.snapshot?.netMinutes} Min. netto · Prüfsumme ${shift.approval.digest?.slice(0, 16)}`,
    }).catch((e) => console.error("[nachtrag] Protokoll", e));
  } else {
    await recordProtocol(companyId, {
      kind: "time.decide", actorEmail: actor.email, actorName: actor.name, refType: "correction", refId: correction.id, digest: recordDigest(updated),
      summary: `Zeit-Nachtrag abgelehnt · ${correction.userName} · ${correction.date} ${correction.startTime} bis ${correction.endTime} Uhr`,
    }).catch((e) => console.error("[nachtrag] Protokoll", e));
  }
  return { ok: true, correction: updated, shiftId };
}

/** Der Person Bescheid geben und den Vorgang festhalten: gleich, ob in der App oder über Nello entschieden. */
export async function tellCorrection(company: { id: string }, user: { email: string; name: string }, correction: TimeCorrection, decision: "freigegeben" | "abgelehnt", note?: string): Promise<void> {
  await recordAudit({
    actorEmail: user.email,
    actorName: user.name,
    targetEmail: correction.userEmail,
    action: "correction.decide",
    summary: `Zeit-Nachtrag von ${correction.userName} (${correction.date} ${correction.startTime}–${correction.endTime} Uhr) ${decision}${note ? ` — „${note}"` : ""}.`,
  });
  if (correction.userEmail.toLowerCase() !== user.email.toLowerCase()) {
    await notifyUser({
      userEmail: correction.userEmail,
      companyId: company.id,
      kind: "correction.decision",
      title: decision === "freigegeben" ? "Nachtrag freigegeben" : "Nachtrag abgelehnt",
      body:
        decision === "freigegeben"
          ? `Deine Zeit vom ${dayDe(correction.date)} (${correction.startTime}–${correction.endTime} Uhr) steht jetzt im Stundenzettel.`
          : `Dein Nachtrag vom ${dayDe(correction.date)} wurde abgelehnt: „${note}"`,
    });
  }
}
