/**
 * Kontrollen / Rundgänge / Abnahmen (Feature-Paket „Schicht-Abschluss +
 * Kontrolle"): Admins dokumentieren Rundgänge, Clients (Auftraggeber)
 * ihre eigenen Kontrollen je Objekt. Gespeichert wird pro Firma eine
 * Liste im selben Speicher wie alles andere (Adapter in store.ts).
 * Sichtbarkeit regelt die Route: Admin sieht alles seiner Firma, ein
 * Client nur seine Objekte (Einsatzort mit seiner E-Mail) + eigene
 * Einträge.
 */
import { getJson, putJson } from "./store";
import type { Inspection } from "./types";

const path = (companyId: string) => `tmax/inspections/${companyId}.json`;
const MAX_ENTRIES = 400;

export async function listInspections(companyId: string): Promise<Inspection[]> {
  const list = (await getJson<Inspection[]>(path(companyId))) || [];
  return [...list].sort((a, b) => b.at.localeCompare(a.at));
}

export async function addInspection(companyId: string, inspection: Inspection): Promise<Inspection[]> {
  const list = await listInspections(companyId);
  const next = [inspection, ...list].slice(0, MAX_ENTRIES);
  await putJson(path(companyId), next);
  return next;
}
