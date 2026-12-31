/**
 * Zurückgeschickte Zeit korrigieren (Prüfung 31.12.2026, 15.6): Schickt die Leitung eine Zeit zurück, ändert die Person
 * selbst Anfang, Ende und Pause, mit Grund. Danach liegt die Schicht wieder bei der Leitung.
 *
 * Nur zurückgeschickte Schichten. Freigegebenes bleibt gesperrt und läuft weiter über den Korrektur-Vorgang.
 * Der alte Stand geht nie verloren: er steht an der Schicht (`timeFixes`) und in der Prüfkette.
 */
import { breakMsTotal, type Shift, type TimeFix } from "./types";

const MAX_MS = 16 * 3600_000;

export type TimeFixInput = { startAt?: unknown; endAt?: unknown; breakMinutes?: unknown; label?: unknown; reason?: unknown };
export type TimeFixResult = { ok: true; shift: Shift; fix: TimeFix; months: string[] } | { ok: false; status: number; error: string };

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const when = (v: unknown) => {
  const d = typeof v === "string" ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};
/** Auf die Minute: die App zeigt und wählt Minuten, Sekunden aus der Erfassung sind keine Änderung. */
const minute = (iso?: string) => Math.floor(Date.parse(iso || "") / 60_000);

/** Reine Rechnung, ohne Speicher: gibt die neue Schicht zurück oder den Satz, warum es nicht geht. */
export function applyTimeFix(shift: Shift, input: TimeFixInput, now = new Date()): TimeFixResult {
  if (shift.status !== "done" || !shift.endAt) return { ok: false, status: 409, error: "Die Schicht läuft noch." };
  if (shift.approval?.status === "freigegeben") return { ok: false, status: 409, error: "Diese Schicht ist freigegeben. Änderungen bitte als Korrektur beantragen." };
  if (shift.approval?.status !== "zurueck") return { ok: false, status: 409, error: "Diese Zeit liegt schon bei deiner Leitung." };
  const reason = clean(input.reason, 300);
  if (reason.length < 3) return { ok: false, status: 400, error: "Bitte schreib kurz dazu, was war." };
  const start = when(input.startAt), end = when(input.endAt);
  if (!start || !end || end <= start) return { ok: false, status: 400, error: "Das Ende muss nach dem Anfang liegen." };
  if (end.getTime() - start.getTime() > MAX_MS) return { ok: false, status: 400, error: "Die Zeit ist zu lang (höchstens 16 Stunden)." };
  if (end.getTime() > now.getTime() + 60_000) return { ok: false, status: 400, error: "Das Ende liegt in der Zukunft." };
  const gross = Math.round((end.getTime() - start.getTime()) / 60_000);
  const oldBreak = Math.round(breakMsTotal(shift) / 60_000);
  const asked = Number(input.breakMinutes);
  const pause = input.breakMinutes === undefined || input.breakMinutes === null || input.breakMinutes === "" ? oldBreak : Math.round(asked);
  if (!Number.isFinite(pause) || pause < 0 || pause >= gross) return { ok: false, status: 400, error: "Die Pause muss kürzer sein als die Zeit." };
  const label = typeof input.label === "string" ? clean(input.label, 80) || undefined : shift.label;

  // Unverändertes behält seinen genauen Stand mit Sekunden.
  const startAt = minute(shift.startAt) === minute(start.toISOString()) ? shift.startAt : start.toISOString();
  const endAt = minute(shift.endAt) === minute(end.toISOString()) ? shift.endAt : end.toISOString();
  const sameBreak = pause === oldBreak;
  const changed = startAt !== shift.startAt || endAt !== shift.endAt || !sameBreak || (label || "") !== (shift.label || "");
  const at = now.toISOString();
  const fix: TimeFix = { at, startAt: shift.startAt, endAt: shift.endAt, breakMinutes: oldBreak, ...(shift.label ? { label: shift.label } : {}), reason, changed, ...(shift.approval.comment ? { asked: shift.approval.comment } : {}) };

  const inside = (p: { startAt: string; endAt?: string }) => p.startAt >= startAt && (p.endAt || p.startAt) <= endAt;
  // Echte Pausen mit Uhrzeit bleiben, solange Dauer und Rahmen stimmen. Sonst zählt nur noch die Dauer (nie erfundene Uhrzeiten).
  const keep = sameBreak && (shift.breaks || []).every(inside);
  const next: Shift = {
    ...shift,
    startAt,
    endAt,
    label,
    breaks: keep ? shift.breaks : [],
    breakMinutesFixed: keep ? shift.breakMinutesFixed : pause > 0 ? pause : undefined,
    // Fahrzeit nur, soweit sie in der neuen Zeit liegt.
    drives: (shift.drives || [])
      .map((d) => ({ ...d, startAt: d.startAt < startAt ? startAt : d.startAt, endAt: (d.endAt || endAt) > endAt ? endAt : d.endAt || endAt }))
      .filter((d) => d.endAt! > d.startAt),
    timeFixes: [...(shift.timeFixes || []), fix].slice(-20),
  };
  delete next.approval;
  return { ok: true, shift: next, fix, months: [shift.startAt, startAt] };
}

const hm = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }) : "");
/** „08:00–12:00", dazu die Pause, wenn es eine gab. */
export const fixSpan = (f: { startAt: string; endAt?: string; breakMinutes?: number }) => `${hm(f.startAt)}–${hm(f.endAt)}${f.breakMinutes ? `, ${f.breakMinutes} min Pause` : ""}`;

/** Satz für die Prüfkette: vorher, jetzt, Grund. */
export function fixSummary(fix: TimeFix, next: Shift): string {
  const now = fixSpan({ startAt: next.startAt, endAt: next.endAt, breakMinutes: Math.round(breakMsTotal(next) / 60_000) });
  const place = (fix.label || "") !== (next.label || "") ? ` · Objekt vorher ${fix.label || "ohne"}, jetzt ${next.label || "ohne"}` : "";
  return fix.changed
    ? `Zurückgeschickte Zeit korrigiert · vorher ${fixSpan(fix)} · jetzt ${now}${place} · Grund: ${fix.reason}`
    : `Zurückgeschickte Zeit bestätigt · ${now} · Grund: ${fix.reason}`;
}
