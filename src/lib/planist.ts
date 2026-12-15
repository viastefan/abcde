/**
 * Plan-Ist-Abgleich (Bündel 8): Je Einsatz eines Tages automatisch
 * Soll (Plan-Eintrag) gegen Ist (erfasste Schicht) — zu spät
 * begonnen, früher gegangen, Über-/Unterzeit, fehlender Einsatz.
 * Die Zuordnung läuft über Person + Tag, der zeitlich nächste
 * Schicht-Start gewinnt. Toleranzen: 5 Minuten beim Start/Ende,
 * 10 Minuten bei der Dauer — darunter gilt der Einsatz als ok.
 */
import { entriesAt, shiftsAt } from "./workdata";
import { companyMembers } from "./company";
import { listEntries } from "./planning";
import { listJson } from "./store";
import { netMs, type Company, type Shift, type StoredUser } from "./types";

const enc = (email: string) => encodeURIComponent(email.toLowerCase());

export const START_TOLERANCE_MIN = 5;
export const DURATION_TOLERANCE_MIN = 10;

export type DeviationFlag =
  | "late" // zu spät begonnen
  | "earlyLeave" // früher gegangen
  | "over" // Überzeit
  | "under" // Unterzeit
  | "missing" // geplanter Einsatz ohne Start
  | "extra"; // Schicht ohne Plan-Eintrag

export type DeviationTone = "ok" | "warn" | "danger" | "live" | "neutral";

export type DeviationRow = {
  email: string;
  name: string;
  entryId?: string;
  title: string;
  plannedStart?: string; // "HH:MM"
  plannedEnd?: string;
  actualStart?: string; // ISO
  actualEnd?: string;
  plannedMinutes: number;
  actualMinutes: number;
  flags: DeviationFlag[];
  tone: DeviationTone;
};

function plannedDate(date: string, time: string): Date {
  return new Date(berlinWallMs(date, time));
}

function plannedMinutesOf(startTime: string, endTime?: string): number {
  if (!endTime) return 0;
  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff > 0 ? diff : 0;
}

export async function deviationsForDate(
  company: Company,
  owner: StoredUser,
  date: string,
  now = new Date(),
): Promise<{ rows: DeviationRow[]; counts: { ok: number; warn: number; danger: number; live: number } }> {
  const members = await companyMembers(company.id);
  const people = [owner, ...members.filter((m) => m.email.toLowerCase() !== owner.email.toLowerCase())];
  const rows: DeviationRow[] = [];
  const today = berlinDateStr(now);
  const dayEnded = date < today;

  for (const person of people) {
    if ((person.memberRole || "worker") === "client") continue;
    const [entries, shifts] = await Promise.all([
      entriesAt(company.id, person.email),
      shiftsAt(company.id, person.email),
    ]);
    const dayEntries = entries
      .filter((e) => e.date === date)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
    const dayShifts = shifts
      .filter((s) => berlinDateStr(s.startAt) === date)
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
    const usedShifts = new Set<string>();

    for (const entry of dayEntries) {
      const plannedStart = plannedDate(date, entry.startTime);
      // Nächste noch freie Schicht zu diesem Plan-Start.
      let best: Shift | undefined;
      let bestDiff = Number.POSITIVE_INFINITY;
      for (const s of dayShifts) {
        if (usedShifts.has(s.id)) continue;
        const diff = Math.abs(new Date(s.startAt).getTime() - plannedStart.getTime());
        if (diff < bestDiff) {
          bestDiff = diff;
          best = s;
        }
      }
      const plannedMin = plannedMinutesOf(entry.startTime, entry.endTime);
      if (!best) {
        const startPassed = dayEnded || plannedStart.getTime() <= now.getTime();
        rows.push({
          email: person.email,
          name: person.name,
          entryId: entry.id,
          title: entry.title,
          plannedStart: entry.startTime,
          plannedEnd: entry.endTime,
          plannedMinutes: plannedMin,
          actualMinutes: 0,
          flags: startPassed ? ["missing"] : [],
          tone: startPassed ? "danger" : "neutral",
        });
        continue;
      }
      usedShifts.add(best.id);
      const actualMin = Math.round(netMs(best) / 60000);
      const flags: DeviationFlag[] = [];
      const startDiffMin = Math.round((new Date(best.startAt).getTime() - plannedStart.getTime()) / 60000);
      if (startDiffMin > START_TOLERANCE_MIN) flags.push("late");
      if (best.status === "done" && entry.endTime && best.endAt) {
        const plannedEnd = plannedDate(date, entry.endTime);
        const endDiffMin = Math.round((plannedEnd.getTime() - new Date(best.endAt).getTime()) / 60000);
        if (endDiffMin > START_TOLERANCE_MIN) flags.push("earlyLeave");
        if (plannedMin > 0) {
          if (actualMin - plannedMin > DURATION_TOLERANCE_MIN) flags.push("over");
          else if (plannedMin - actualMin > DURATION_TOLERANCE_MIN) flags.push("under");
        }
      }
      const tone: DeviationTone =
        best.status !== "done" ? "live" : flags.length ? "warn" : "ok";
      rows.push({
        email: person.email,
        name: person.name,
        entryId: entry.id,
        title: entry.title,
        plannedStart: entry.startTime,
        plannedEnd: entry.endTime,
        actualStart: best.startAt,
        actualEnd: best.endAt,
        plannedMinutes: plannedMin,
        actualMinutes: actualMin,
        flags,
        tone,
      });
    }

    // Schichten ohne Plan-Eintrag: ehrlich als „extra" zeigen.
    for (const s of dayShifts) {
      if (usedShifts.has(s.id)) continue;
      rows.push({
        email: person.email,
        name: person.name,
        title: s.label || "Schicht",
        actualStart: s.startAt,
        actualEnd: s.endAt,
        plannedMinutes: 0,
        actualMinutes: Math.round(netMs(s) / 60000),
        flags: ["extra"],
        tone: s.status !== "done" ? "live" : "neutral",
      });
    }
  }

  const counts = {
    ok: rows.filter((r) => r.tone === "ok").length,
    warn: rows.filter((r) => r.tone === "warn").length,
    danger: rows.filter((r) => r.tone === "danger").length,
    live: rows.filter((r) => r.tone === "live").length,
  };
  return { rows, counts };
}

/* ── Europe/Berlin-Wandzeit ──────────────────────────────────────────── */
// Schicht-Datum und „heute" sind Berliner Kalendertage, Plan-Zeiten
// Berliner Wandzeiten — unabhängig von der Server-Zeitzone (wie in
// payroll.ts, Arbeitsort-Prinzip).

const berlinFmt = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Berlin",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function berlinParts(ms: number): { y: number; mo: number; d: number; minutesOfDay: number } {
  const parts = berlinFmt.formatToParts(new Date(ms));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value || 0);
  return {
    y: get("year"),
    mo: get("month"),
    d: get("day"),
    minutesOfDay: get("hour") * 60 + get("minute"),
  };
}

/** Berliner Kalendertag („YYYY-MM-DD") eines Zeitpunkts.
 *  Wird auch von teamstats.ts und den Zeiten-/Bericht-Routen geteilt,
 *  damit alle Auswertungen denselben Schicht-Tag verwenden. */
export function berlinDateStr(value: string | Date): string {
  const p = berlinParts(new Date(value).getTime());
  return `${p.y}-${String(p.mo).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

/** UTC-Zeitpunkt einer Berliner Wandzeit (Datum „YYYY-MM-DD" + Zeit „HH:MM"). */
export function berlinWallMs(date: string, time: string): number {
  const [y, mo, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  let guess = Date.UTC(y, mo - 1, d, hh, mm, 0);
  for (let i = 0; i < 3; i++) {
    const p = berlinParts(guess);
    const wallMs = Date.UTC(p.y, p.mo - 1, p.d) + p.minutesOfDay * 60000;
    const diff = Date.UTC(y, mo - 1, d, hh, mm) - wallMs;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}
