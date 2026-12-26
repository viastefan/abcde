/**
 * Karten in Nellos Antworten (Stefan, 26.12.2026, 22:32): statt nur Text zeigt Nello Aufgaben, Menschen, Schichten und Stunden so, wie sie
 * sonst in der App aussehen, und man kann sie antippen. `reply` enthält immer die ganze Antwort als Text: ältere Apps, das Vorlesen und
 * der Verlauf brauchen nur ihn. `intro` ist der kurze Satz über der Karte.
 */
export type ShowTask = { id: string; title: string; site: string; day: string; late: boolean; done: number; total: number; room?: { index: number; name: string } };
export type ShowPerson = { name: string; email: string; text: string; value: string };
export type Show =
  | { kind: "tasks"; items: ShowTask[]; more: number }
  | { kind: "people"; items: ShowPerson[]; more: number }
  | { kind: "shift"; site: string; day: string; date: string; time: string }
  | { kind: "hours"; month: string; days: Record<string, number> };
export type Fact = { reply: string; intro?: string; show?: Show };
