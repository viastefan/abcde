/**
 * Fokus-Regeln (Stefan, 29.12.2026, 23:18): wer an welchen Tagen worauf achtet.
 * Beispiel: im Injoy montags und dienstags die Kursräume, Kerstin mittwochs und donnerstags die WCs, freitags alle die Sauna.
 *
 * Je Firma eine Liste. Eine Regel gilt für ein Objekt, für bestimmte Wochentage und für alle oder für eine Person.
 * Reine Planungshilfe der Leitung: keine Lohn- oder Gesundheitsdaten, nichts davon geht an ein Sprachmodell.
 */
import { getJson, putJson } from "./store";

export type FocusRule = {
  id: string;
  /** Name des Objekts, wie er am Objekt steht. */
  site: string;
  /** Wochentage, 1 = Montag bis 7 = Sonntag. */
  days: number[];
  /** Worauf geachtet wird, z. B. „Kursräume". */
  what: string;
  /** Adresse der Person; fehlt sie, gilt die Regel für alle am Objekt. */
  who?: string;
  whoName?: string;
};

export const FOCUS_MAX = 30;
const path = (companyId: string) => `tmax/focus/${companyId}.json`;
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export async function listFocus(companyId: string): Promise<FocusRule[]> {
  return (await getJson<{ rules: FocusRule[] }>(path(companyId)))?.rules ?? [];
}

/** Eingabe der Leitung säubern. Unbekannte Personen und leere Zeilen fallen heraus, nie ein Fehler wegen einer einzelnen Zeile. */
export function cleanFocus(input: unknown, site: string, people: { email: string; name: string }[]): FocusRule[] {
  const list = Array.isArray(input) ? input : [];
  const out: FocusRule[] = [];
  for (const raw of list.slice(0, FOCUS_MAX)) {
    const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const what = String(r.what ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
    const days = [...new Set((Array.isArray(r.days) ? r.days : []).map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort((a, b) => a - b);
    if (!what || !days.length) continue;
    const mail = typeof r.who === "string" ? r.who.trim().toLowerCase() : "";
    const person = mail ? people.find((p) => p.email.toLowerCase() === mail) : undefined;
    if (mail && !person) continue;
    const id = typeof r.id === "string" && /^[a-z0-9-]{6,40}$/i.test(r.id) ? r.id : crypto.randomUUID();
    out.push({ id, site, days, what, ...(person ? { who: person.email.toLowerCase(), whoName: person.name } : {}) });
  }
  return out;
}

/** Ersetzt die Regeln eines Objekts, die der anderen Objekte bleiben stehen. */
export async function saveSiteFocus(companyId: string, site: string, rules: FocusRule[]): Promise<FocusRule[]> {
  const rest = (await listFocus(companyId)).filter((r) => !same(r.site, site));
  await putJson(path(companyId), { rules: [...rest, ...rules] });
  return rules;
}

/** Wochentag eines Tages `YYYY-MM-DD`: 1 = Montag bis 7 = Sonntag. */
export function weekdayOf(day: string): number {
  const d = new Date(`${day}T12:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** Was an diesem Tag für diese Person gilt. Ohne `site`: an allen Objekten. */
export function focusOn(rules: FocusRule[], day: string, email: string, site?: string): FocusRule[] {
  const wd = weekdayOf(day), mail = email.toLowerCase();
  return rules.filter((r) => r.days.includes(wd) && (!r.who || r.who === mail) && (!site || same(r.site, site)));
}
