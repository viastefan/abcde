/**
 * Seiten-Aktion im Kopf (Stefan, 13.12.2026, 23:07 Uhr): Keine schwarzen
 * Knöpfe mehr rechts neben Seitentiteln. Eine Unterseite meldet ihre
 * Hauptaktion hier an, und das „+" oben im Kopf führt genau diese aus
 * (Dokumente → Hochladen, Aufgaben → Neue Aufgabe, Objekte → Neues
 * Objekt). Ohne angemeldete Aktion öffnet das „+" das Aktionen-Menü.
 */
export type PageActionDef = { label: string; icon: "plus" | "upload"; run: () => void };

export const PAGE_ACTION_EVENT = "schifta:page-action";
let current: PageActionDef | null = null;

export function getPageAction(): PageActionDef | null {
  return current;
}

export function setPageAction(a: PageActionDef | null) {
  current = a;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PAGE_ACTION_EVENT));
}
