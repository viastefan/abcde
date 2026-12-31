/**
 * Einsätze und Schichten einer Person AUS SICHT EINER FIRMA (Mehrere
 * Arbeitgeber, 15.12.2026). Überall nutzen, wo eine Firma Daten anderer
 * liest: Zeiten bei einem weiteren Arbeitgeber kommen hier nie durch.
 * Die Person selbst liest ihre Daten weiter direkt und sieht alles.
 */
import { findUser } from "./auth";
import { homeInfo, homeInfoOf, scopeTo } from "./employers";
import { formerAt } from "./former";
import { listJson } from "./store";
import type { ScheduleEntry, Shift } from "./types";

const enc = (email: string) => encodeURIComponent(email.toLowerCase());

async function scope<T extends { companyId?: string; createdAt?: string }>(companyId: string, email: string, items: T[]): Promise<T[]> {
  if (!items.length) return items;
  let home = homeInfoOf(email);
  if (!home) {
    const u = await findUser(email);
    // Konto gelöscht: die Firma liest ihre Zeiten weiter. Was wem gehört, steht im Eintrag über Ehemalige; ohne ihn zählt nur der Vermerk am Datensatz.
    home = u ? homeInfo(u) : (await formerAt(companyId, email)) || { homeCompanyId: "unbekannt" };
  }
  return scopeTo(companyId, home, items);
}

export async function shiftsAt(companyId: string, email: string): Promise<Shift[]> {
  return scope(companyId, email, await listJson<Shift>(`tmax/shifts/${enc(email)}/`));
}

export async function entriesAt(companyId: string, email: string): Promise<ScheduleEntry[]> {
  const all = await scope(companyId, email, await listJson<ScheduleEntry>(`tmax/schedule/${enc(email)}/`));
  return all.sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`));
}

/** Eine einzelne Schicht: gehört sie zu dieser Firma? */
export async function belongsTo(companyId: string, email: string, item: { companyId?: string; createdAt?: string }): Promise<boolean> {
  return (await scope(companyId, email, [item])).length === 1;
}
