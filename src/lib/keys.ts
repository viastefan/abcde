/**
 * Schlüsselverwaltung (14.12.2026): Die Leitung sieht je Objekt, wie viele
 * Schlüssel es gibt und wer welchen hat. Jede Übergabe steht im Verlauf
 * des Schlüssels. Mitarbeiter sehen nur die Schlüssel, die sie halten.
 */
import { listJson } from "./store";

export type KeyEvent = { at: string; action: "angelegt" | "ausgegeben" | "zurück"; holderEmail?: string; holderName?: string; byName: string };
export type SiteKey = {
  id: string;
  companyId: string;
  siteName: string;
  label: string;
  holderEmail?: string;
  holderName?: string;
  issuedAt?: string;
  note?: string;
  createdAt: string;
  history: KeyEvent[];
};

export const keyPath = (companyId: string, id: string) => `tmax/keys/${companyId}/${id}.json`;
export const keyPrefix = (companyId: string) => `tmax/keys/${companyId}/`;

export async function listKeys(companyId: string): Promise<SiteKey[]> {
  const all = await listJson<SiteKey>(keyPrefix(companyId));
  return all.sort((a, b) => a.siteName.localeCompare(b.siteName) || a.label.localeCompare(b.label));
}
