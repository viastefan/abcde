/**
 * Ausgaben-Modul (Bündel 13): Der Admin erfasst Firmen-Ausgaben
 * (Putzmittel, Geräte, Fahrtkosten, Material, Sonstiges) — manuell
 * oder per Kassenbon-Scan. Der Bon bleibt als Beleg an der Ausgabe
 * abgelegt und fließt in die Steuer-Vorbereitung ein. Beträge sind
 * Brutto-Eingaben des Admins; nichts wird automatisch erfunden —
 * was der Scan nicht sicher erkennt, bleibt leer zur Hand-Eingabe.
 */
import { listJson } from "./store";

export type ExpenseCategory = "putzmittel" | "geraete" | "fahrtkosten" | "material" | "sonstiges";

export const EXPENSE_CATEGORIES: { id: ExpenseCategory; label: string }[] = [
  { id: "putzmittel", label: "Putzmittel" },
  { id: "geraete", label: "Geräte" },
  { id: "fahrtkosten", label: "Fahrtkosten" },
  { id: "material", label: "Material" },
  { id: "sonstiges", label: "Sonstiges" },
];

export const expenseCategoryLabel = (id: string): string =>
  EXPENSE_CATEGORIES.find((c) => c.id === id)?.label || "Sonstiges";

export type Expense = {
  id: string;
  companyId: string;
  /** Brutto-Betrag in Euro, vom Admin bestätigt. */
  amount: number;
  category: ExpenseCategory;
  /** YYYY-MM-DD — Datum auf dem Bon / der Ausgabe. */
  date: string;
  note?: string;
  /** Objekt, zu dem die Ausgabe gehört (optional, Freitext wie im Rest der App). */
  siteName?: string;
  /** Händler vom Bon (Scan-Vorschlag, vom Admin bestätigt/korrigiert). */
  merchant?: string;
  /** Beleg-Foto: Ablage-URL aus der Foto-/Dokumenten-Pipeline. */
  receiptUrl?: string;
  receiptName?: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt?: string;
};

export const expensePath = (companyId: string, id: string) =>
  `tmax/expenses/${companyId}/${id}.json`;
export const expensePrefix = (companyId: string) => `tmax/expenses/${companyId}/`;

export async function listExpenses(companyId: string, month?: string): Promise<Expense[]> {
  const all = await listJson<Expense>(expensePrefix(companyId));
  const filtered = month ? all.filter((e) => e.date.startsWith(month)) : all;
  return filtered.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
}

export type ExpenseTotals = {
  total: number;
  count: number;
  byCategory: { category: ExpenseCategory; label: string; total: number; count: number }[];
};

const round2 = (v: number) => Math.round(v * 100) / 100;

export function expenseTotals(expenses: Expense[]): ExpenseTotals {
  const byCategory = EXPENSE_CATEGORIES.map((c) => {
    const rows = expenses.filter((e) => e.category === c.id);
    return {
      category: c.id,
      label: c.label,
      total: round2(rows.reduce((sum, e) => sum + e.amount, 0)),
      count: rows.length,
    };
  });
  return {
    total: round2(expenses.reduce((sum, e) => sum + e.amount, 0)),
    count: expenses.length,
    byCategory,
  };
}

/**
 * Kategorie-Vorschlag aus Händler-/Bon-Text (regelbasiert, ehrlich als
 * Vorschlag gekennzeichnet — der Admin bestätigt oder ändert ihn).
 * Kein Treffer = keine Vorgabe.
 */
export function suggestExpenseCategory(text: string): ExpenseCategory | null {
  const t = text.toLowerCase();
  if (/(tankstelle|aral|shell|esso|jet\b|benzin|diesel|kraftstoff|park)/.test(t)) return "fahrtkosten";
  if (/(rossmann|drogerie|\bdm\b|reinigung|putz|waschmittel|hygiene)/.test(t)) return "putzmittel";
  if (/(baumarkt|obi\b|hornbach|bauhaus|werkzeug|maschine|gerät|geraet|staubsauger)/.test(t)) return "geraete";
  if (/(metro|selgros|handelshof|großhandel|grosshandel|büro|buero|papier)/.test(t)) return "material";
  return null;
}
