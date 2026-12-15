/**
 * Fälschungssichere Zeit-Freigabe (Sicherheits-Runde, 13.12.2026).
 *
 * Gesetz: Eine freigegebene Schicht ist GESPERRT. Niemand ändert sie
 * still — weder die Kraft noch ein Admin, weder per App noch per API,
 * MCP oder Import. Eine Korrektur ist ein NEUER Datensatz, der auf das
 * Original verweist (correctsShiftId), eine Pflicht-Begründung trägt
 * und selbst freigegeben wird. Das Original bleibt für immer lesbar.
 *
 * Jede Freigabe speichert einen Schnappschuss der freigegebenen Werte
 * und deren Prüfsumme (SHA-256 über die lohnrelevanten Felder). Weicht
 * der Datensatz später vom Schnappschuss ab, meldet verifyApproval()
 * das sofort — zusätzlich steht die Freigabe mit derselben Prüfsumme in
 * der Prüfsummen-Kette des Arbeitsprotokolls (lib/protocol).
 */
import { createHash } from "crypto";
import { breakMsTotal, driveMsTotal, netMs, type Shift } from "./types";

/** Die lohnrelevanten Werte einer Schicht in fester Reihenfolge. */
export function approvalSnapshot(shift: Shift): {
  startAt: string;
  endAt: string | null;
  netMinutes: number;
  breakMinutes: number;
  driveMinutes: number;
} {
  return {
    startAt: shift.startAt,
    endAt: shift.endAt || null,
    netMinutes: Math.round(netMs(shift) / 60000),
    breakMinutes: Math.round(breakMsTotal(shift) / 60000),
    driveMinutes: Math.round(driveMsTotal(shift) / 60000),
  };
}

/** Kanonische Zeichenkette aller Felder, die Geld werden können. */
function canonical(shift: Shift): string {
  return JSON.stringify({
    id: shift.id,
    userEmail: shift.userEmail.toLowerCase(),
    startAt: shift.startAt,
    endAt: shift.endAt || null,
    breaks: (shift.breaks || []).map((b) => [b.startAt, b.endAt || null]),
    drives: (shift.drives || []).map((d) => [d.startAt, d.endAt || null]),
    breakMinutesFixed: shift.breakMinutesFixed ?? null,
    label: shift.label || null,
    correctsShiftId: shift.correctsShiftId || null,
    // Nur wenn vorhanden, damit ältere Prüfsummen gültig bleiben.
    ...(shift.goodwill ? { goodwill: shift.goodwill.minutes } : {}),
  });
}

/** Prüfsumme der lohnrelevanten Felder (stabil, unabhängig von Unterschriften/Fotos). */
export function shiftTimeDigest(shift: Shift): string {
  return createHash("sha256").update(canonical(shift)).digest("hex");
}

export type ApprovalCheck = "ok" | "abweichung" | "ohne-pruefsumme" | "offen";

/**
 * Stimmt die freigegebene Schicht noch mit ihrem Freigabe-Stand überein?
 * „ohne-pruefsumme" = Alt-Freigabe aus der Zeit vor dieser Runde.
 */
export function verifyApproval(shift: Shift): ApprovalCheck {
  if (shift.approval?.status !== "freigegeben") return "offen";
  if (!shift.approval.digest) return "ohne-pruefsumme";
  return shift.approval.digest === shiftTimeDigest(shift) ? "ok" : "abweichung";
}

/** Ist diese Schicht gegen jede Änderung gesperrt? */
export function isLocked(shift: Shift): boolean {
  return shift.approval?.status === "freigegeben";
}

/**
 * Die für Lohn und Export gültigen Schichten einer Person:
 * freigegebene Schichten — ersetzt durch ihre freigegebene Korrektur,
 * falls es eine gibt (die jüngste gewinnt). Das Original bleibt im
 * Datenbestand, zählt aber nicht doppelt. Korrekturen tragen
 * `correction: true`, damit Exporte sie kennzeichnen können.
 */
export function effectiveApproved(shifts: Shift[]): (Shift & { correction?: boolean })[] {
  const approved = shifts.filter((s) => s.status === "done" && isLocked(s));
  const latestFix = new Map<string, Shift>();
  for (const s of approved) {
    if (!s.correctsShiftId) continue;
    const prev = latestFix.get(s.correctsShiftId);
    if (!prev || (s.approval?.at || "") > (prev.approval?.at || "")) latestFix.set(s.correctsShiftId, s);
  }
  // Eine Korrektur kann selbst korrigiert werden — dann zählt nur die letzte Kette.
  const replaced = new Set<string>();
  for (const s of approved) if (s.correctsShiftId) replaced.add(s.correctsShiftId);
  const out: (Shift & { correction?: boolean })[] = [];
  for (const s of approved) {
    if (replaced.has(s.id)) continue;
    if (s.correctsShiftId && latestFix.get(s.correctsShiftId)?.id !== s.id) continue;
    out.push(s.correctsShiftId ? { ...s, correction: true } : s);
  }
  return out;
}
