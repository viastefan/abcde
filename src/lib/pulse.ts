import { getJson, putJson } from "./store";

/**
 * Puls der Firma (Stefan, 15.12.2026: „Live-Aktualisierung beim Admin immer").
 * Jede Änderung setzt einen Zeitstempel. Die Apps fragen nur diesen einen Wert
 * alle paar Sekunden ab (`/api/live`) und laden erst neu, wenn er sich ändert.
 * Gesetzt wird er in `recordProtocol`, `recordAudit`, `notifyUser` und im Aufgaben-Weg.
 */
const path = (companyId: string) => `tmax/pulse/${companyId}.json`;

export async function touchPulse(companyId?: string | null): Promise<void> {
  if (companyId) await putJson(path(companyId), { at: Date.now() }).catch(() => undefined);
}
export async function readPulse(companyId: string): Promise<number> {
  return (await getJson<{ at?: number }>(path(companyId)).catch(() => null))?.at || 0;
}
