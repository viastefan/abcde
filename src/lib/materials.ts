/**
 * Materialbestellungen (Bündel 3): Arbeitskräfte reichen ein, was auf
 * dem Objekt fehlt (Artikel + Menge als Freitext-Positionen); der
 * Admin sieht alle Bestellungen der Firma und setzt den Status
 * offen → bestellt → erledigt. Gleicher Store-Adapter wie alles andere.
 */
import { listJson } from "./store";
import type { MaterialOrder } from "./types";

export const materialPath = (companyId: string, id: string) =>
  `tmax/materials/${companyId}/${id}.json`;
export const materialPrefix = (companyId: string) => `tmax/materials/${companyId}/`;

/** Alle Bestellungen einer Firma, neueste zuerst. */
export async function listMaterialOrders(companyId: string): Promise<MaterialOrder[]> {
  const all = await listJson<MaterialOrder>(materialPrefix(companyId));
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
