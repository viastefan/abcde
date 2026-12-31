import { randomUUID } from "crypto";
import { deleteJson, getJson, listJson, putJson } from "./store";
import { weekdayOf, type Availability, type AvailabilityException, type AvailabilityV2, type AvailabilityWindow } from "./types";


/**
 * Verfügbarkeit v2 (Integrationsplan Phase 1): firmen-scoped,
 * Mehrfenster je Wochentag, Datums-Ausnahmen, „lieber nicht"-Wünsche.
 * Auswertungs-Priorität (Plan): genehmigte Abwesenheit (woanders) >
 * Datums-Ausnahme > Wochenregel. Migration: Der alte Datensatz
 * (tmax/availability/{email}.json, ein Fenster je Tag) wird beim
 * ersten Lesen in die v2-Form überführt und beim ersten Schreiben
 * firmen-scoped abgelegt (lazy, ohne Datenverlust).
 */
const v2Path = (companyId: string, email: string) =>
  `tmax/availability/${companyId}/${encodeURIComponent(email.toLowerCase())}.json`;
const legacyPath = (email: string) => `tmax/availability/${encodeURIComponent(email.toLowerCase())}.json`;
const exceptionPrefix = (companyId: string) => `tmax/availability-exceptions/${companyId}/`;
const exceptionPath = (companyId: string, id: string) => `${exceptionPrefix(companyId)}${id}.json`;

export async function getAvailabilityV2(
  companyId: string,
  email: string,
): Promise<AvailabilityV2 | null> {
  const v2 = await getJson<AvailabilityV2>(v2Path(companyId, email));
  if (v2) return v2;
  const legacy = await getJson<Availability>(legacyPath(email));
  if (!legacy) return null;
  const weekly: AvailabilityV2["weekly"] = {};
  for (const [day, slot] of Object.entries(legacy.weekly || {})) {
    if (!slot) continue;
    weekly[Number(day)] = slot === "off" ? "off" : [{ from: slot.from, to: slot.to }];
  }
  return {
    companyId,
    userEmail: email.toLowerCase(),
    weekly,
    updatedAt: legacy.updatedAt || new Date().toISOString(),
  };
}

export async function saveAvailabilityV2(
  companyId: string,
  email: string,
  weekly: AvailabilityV2["weekly"],
  undesiredWeekdays?: number[],
  monthlyTarget?: number,
): Promise<AvailabilityV2> {
  const record: AvailabilityV2 = {
    companyId,
    userEmail: email.toLowerCase(),
    weekly,
    undesiredWeekdays: undesiredWeekdays || [],
    monthlyTarget:
      typeof monthlyTarget === "number" && monthlyTarget > 0
        ? Math.min(31, Math.round(monthlyTarget))
        : undefined,
    updatedAt: new Date().toISOString(),
  };
  await putJson(v2Path(companyId, email), record);
  return record;
}

export async function listExceptions(
  companyId: string,
  email: string,
): Promise<AvailabilityException[]> {
  const all = await listJson<AvailabilityException>(exceptionPrefix(companyId));
  return all
    .filter((e) => e.userEmail.toLowerCase() === email.toLowerCase())
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function addException(
  companyId: string,
  email: string,
  input: { date: string; kind: "off" | "window"; windows?: AvailabilityWindow[]; note?: string },
): Promise<AvailabilityException> {
  const record: AvailabilityException = {
    id: randomUUID(),
    companyId,
    userEmail: email.toLowerCase(),
    date: input.date,
    kind: input.kind,
    windows: input.kind === "window" ? input.windows || [] : undefined,
    note: input.note?.slice(0, 140),
    createdAt: new Date().toISOString(),
  };
  await putJson(exceptionPath(companyId, record.id), record);
  return record;
}

export async function removeException(companyId: string, id: string): Promise<void> {
  await deleteJson(exceptionPath(companyId, id));
}

/**
 * Fenster eines Tages: Ausnahme schlägt Wochenregel.
 * Rückgabe: Fenster-Liste, "off" (nicht verfügbar) oder null (nichts
 * hinterlegt — gilt als NICHT automatisch einteilbar, Plan-Regel 3).
 */
export function windowsForDate(
  v2: AvailabilityV2 | null,
  exceptions: AvailabilityException[],
  date: string,
): AvailabilityWindow[] | "off" | null {
  const ex = exceptions.find((e) => e.date === date);
  if (ex) return ex.kind === "off" ? "off" : ex.windows || [];
  if (!v2) return null;
  const slot = v2.weekly[weekdayOf(date)];
  if (slot === undefined) return null;
  return slot;
}

/** Liegt [start,end) vollständig in einem Fenster des Tages? */
export function withinWindows(
  windows: AvailabilityWindow[] | "off" | null,
  startTime: string,
  endTime?: string,
): boolean {
  if (!windows || windows === "off" || windows.length === 0) return false;
  const end = endTime || startTime;
  // Über Mitternacht (22:00 bis 06:00): das Fenster muss bis zum Ende des Tages reichen oder selbst über die Nacht gehen.
  const night = Boolean(endTime) && end <= startTime;
  return windows.some((w) => {
    const late = w.to <= w.from;
    if (startTime < w.from) return false;
    if (night) return late ? end <= w.to : w.to >= "23:59";
    return late || end <= w.to;
  });
}
