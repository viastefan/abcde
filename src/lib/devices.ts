/**
 * Geräte (Bündel 10): Der Admin pflegt die Geräte der Firma (Name,
 * Art, Objekt, Wartungs-Termin); Kräfte sehen die Geräte ihrer
 * Objekte. Fällige Wartung wird dem Admin als Hinweis gezeigt
 * (Heute-Ansicht + Job-Benachrichtigung).
 */
import { listJson } from "./store";
import type { Device } from "./types";

export const devicePath = (companyId: string, id: string) =>
  `tmax/devices/${companyId}/${id}.json`;
export const devicePrefix = (companyId: string) => `tmax/devices/${companyId}/`;

/** Alle Geräte einer Firma, nach Name sortiert. */
export async function listDevices(companyId: string): Promise<Device[]> {
  const all = await listJson<Device>(devicePrefix(companyId));
  return all.sort((a, b) => a.name.localeCompare(b.name));
}

/** Art-Vorschläge für das Formular (Freitext bleibt möglich). */
export const DEVICE_KINDS = [
  "Akku-Sauger",
  "Staubsauger",
  "Nass-/Trockensauger",
  "Scheuersaugmaschine",
  "Einscheibenmaschine",
  "Bohnermaschine",
  "Kehrmaschine",
  "Saugroboter",
  "Hochdruckreiniger",
  "Dampfreiniger",
  "Reinigungswagen",
  "Reinigungsmaschine",
  "Leiter",
  "Fahrzeug",
  "Sonstiges",
] as const;
