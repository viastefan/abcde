/**
 * Materialbestellungen (Bündel 3): Arbeitskräfte reichen ein, was auf
 * dem Objekt fehlt (Artikel + Menge als Freitext-Positionen); der
 * Admin sieht alle Bestellungen der Firma und setzt den Status
 * offen → bestellt → erledigt. Gleicher Store-Adapter wie alles andere.
 */
import { listJson } from "./store";
import type { MaterialItem, MaterialOrder, MaterialStatus } from "./types";

export const materialPath = (companyId: string, id: string) =>
  `tmax/materials/${companyId}/${id}.json`;
export const materialPrefix = (companyId: string) => `tmax/materials/${companyId}/`;

/** Alle Bestellungen einer Firma, neueste zuerst. */
export async function listMaterialOrders(companyId: string): Promise<MaterialOrder[]> {
  const all = await listJson<MaterialOrder>(materialPrefix(companyId));
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Ein Posten in einem Satz: „Müllbeutel × 2 (die blauen, 60 l)". Die Notiz gehört zum Posten und steht überall dabei. */
export const itemLine = (i: MaterialItem) => `${i.label}${i.qty ? ` × ${i.qty}` : ""}${i.note ? ` (${i.note})` : ""}`;
export const itemList = (items: MaterialItem[]) => items.map(itemLine).join(", ");

/** So heißen die Stufen für die Person, die gemeldet hat: gemeldet → bestellt → ist da. */
export const MATERIAL_STEP_LABELS: Record<MaterialStatus, string> = { offen: "Gemeldet", bestellt: "Bestellt", erledigt: "Ist da" };

/**
 * Wer darf was (Stefan, 02.01.2027: „Logik im Backend fertig machen"):
 * - Melden: alle im Team; Mitarbeitende immer für ein Objekt, die Leitung auch für alle.
 * - Zurückziehen: nur wer gemeldet hat, und nur solange noch niemand bestellt hat.
 * - Stufe setzen: nur die Leitung. Vor und zurück geht beides (verklickt), „ist da" ohne „bestellt" zählt als beides.
 */
export function stepTo(order: MaterialOrder, status: MaterialStatus, by: string, at: string): MaterialOrder {
  const next: MaterialOrder = { ...order, status, statusBy: by, statusAt: at };
  if (status === "offen") { delete next.orderedAt; delete next.orderedBy; delete next.doneAt; delete next.doneBy; }
  if (status === "bestellt") { next.orderedAt = order.orderedAt || at; next.orderedBy = order.orderedBy || by; delete next.doneAt; delete next.doneBy; }
  if (status === "erledigt") { next.orderedAt = order.orderedAt || at; next.orderedBy = order.orderedBy || by; next.doneAt = at; next.doneBy = by; }
  return next;
}
