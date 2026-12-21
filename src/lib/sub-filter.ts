/**
 * Unterauswahl einer Seite (Stefan, 21.12.2026: „nie zwei Reiter-Reihen untereinander").
 * Die Seite meldet ihre Auswahl hier an, die Leiste darüber (HubTabs) zeigt sie im
 * gewählten Reiter und klappt die Möglichkeiten darunter auf. Ohne Leiste zeigt die
 * Seite sie selbst als eine Kapsel (SubFilter).
 */
export type SubOption = { id: string; label: string; n?: number };
export type SubDef = { label: string; value: string; base: string; options: SubOption[]; pick: (id: string) => void };

let cur: SubDef | null = null;
let hosts = 0;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const subFilter = {
  get: () => cur,
  hosted: () => hosts > 0,
  set(v: SubDef | null) { cur = v; emit(); },
  clear(v: SubDef) { if (cur === v) { cur = null; emit(); } },
  host() { hosts++; emit(); return () => { hosts--; emit(); }; },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
};
