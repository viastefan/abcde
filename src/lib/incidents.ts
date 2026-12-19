/**
 * Unfallmeldungen: Mitarbeitende melden Verletzung oder Beinahe-Unfall mit Fotos,
 * die Leitung sieht alles der Firma, setzt den Stand (neu → in Prüfung → bei Versicherung → abgeschlossen)
 * und kann einen druckbaren Bericht für die Versicherung öffnen. Gleicher Store-Adapter wie alles andere.
 */
import { listJson } from "./store";
import type { Incident } from "./types";

export const incidentPath = (companyId: string, id: string) => `tmax/incidents/${companyId}/${id}.json`;
export const incidentPrefix = (companyId: string) => `tmax/incidents/${companyId}/`;

/** Alle Meldungen einer Firma, neueste zuerst. */
export async function listIncidents(companyId: string): Promise<Incident[]> {
  const all = await listJson<Incident>(incidentPrefix(companyId));
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
