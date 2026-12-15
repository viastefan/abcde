/**
 * Einsätze und Schichten einer Person AUS SICHT EINER FIRMA (Mehrere
 * Arbeitgeber, 15.12.2026). Überall nutzen, wo eine Firma Daten anderer
 * liest: Zeiten bei einem weiteren Arbeitgeber kommen hier nie durch.
 * Die Person selbst liest ihre Daten weiter direkt und sieht alles.
 */
import { findUser } from "./auth";
import { homeOf, scopeTo } from "./employers";
import { listJson } from "./store";
import type { ScheduleEntry, Shift } from "./types";

const enc = (email: string) => encodeURIComponent(email.toLowerCase());

async function scope<T extends { companyId?: string }>(companyId: string, email: string, items: T[]): Promise<T[]> {
  if (!items.length) return items;
  let home = homeOf(email);
  if (home === undefined) home = (await findUser(email))?.homeCompanyId || null;
  return scopeTo(companyId, { homeCompanyId: home || undefined }, items);
}

export async function shiftsAt(companyId: string, email: string): Promise<Shift[]> {
  return scope(companyId, email, await listJson<Shift>(`tmax/shifts/${enc(email)}/`));
}

export async function entriesAt(companyId: string, email: string): Promise<ScheduleEntry[]> {
  const all = await scope(companyId, email, await listJson<ScheduleEntry>(`tmax/schedule/${enc(email)}/`));
  return all.sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`));
}

/** Eine einzelne Schicht: gehört sie zu dieser Firma? */
export async function belongsTo(companyId: string, email: string, item: { companyId?: string }): Promise<boolean> {
  return (await scope(companyId, email, [item])).length === 1;
}
