/**
 * Leitplanken des Marktplatzes gegen Scheinselbstständigkeit (28.12.2026). Reine Rechnungen, Server und Oberfläche teilen sie.
 * Quellen und Begründung: docs/recht/marktplatz.md. Das Gesetz nennt keine feste Zahl von Tagen und keinen festen Preis:
 * die Werte hier sind unsere vorsichtige Grenze und stehen nur an dieser Stelle.
 */
/** Es zählen nur Tage aus Marktplatz-Aufträgen. Schichten von Angestellten zählen nie (Stefan, 28.12.2026). */
export const BOND = { days: 90, hint: 4, stop: 8 };
/** Mindestpreis je Stunde im Marktplatz: für Aufträge und für den eigenen Preis im Profil. */
export const MIN_RATE = 15;
/** Darunter liegt ein Preis nahe an dem, was Angestellte den Betrieb kosten (rund 15 € Lohn plus Abgaben, Urlaub, Feiertage: rund 21 €). */
export const NEAR_WAGE = 21;
/** So viel muss mindestens dastehen, damit ein Ergebnis beschrieben ist. */
export const RESULT_MIN = 15;
/** Nach einem Jahr bestätigt jede Person ihre Angaben neu: Gewerbe und Versicherung können enden. */
export const PASS_DAYS = 365;

const DAY = 86_400_000;
const num = (d: string) => Date.parse(`${d}T12:00:00Z`);
/** Meiste Einsatztage in einem Zeitraum von `BOND.days`, der den neuen Tag enthält. Zwei Aufträge am selben Tag zählen einmal. */
export function bondDays(dates: string[], date: string): number {
  const all = [...new Set([...dates, date])].map(num).sort((a, b) => a - b), at = num(date);
  return Math.max(...all.filter((d) => d <= at && at - d < BOND.days * DAY).map((from) => all.filter((d) => d >= from && d - from < BOND.days * DAY).length));
}

/** Schwarzarbeit: so etwas geht nicht online. */
const STOP = /schwarzarbeit|schwarz\s+(?:bezahl|arbeit|auf die hand)|ohne\s+rechnung|(?:bar|cash)\s+(?:auf\s+die\s+(?:hand|kralle)|ohne)|unter\s+der\s+hand/i;
/** Klingt nach Personal statt nach Auftrag. Nur ein Hinweis, keine Sperre. */
const STAFF = /dienstplan|schichtplan|schichtleit|vorarbeiter|einarbeit|dienstkleidung|firmenkleidung|probearbeit|minijob|aushilfe|festanstellung|teilzeit|vollzeit|mitarbeiter(?:in)?\s+gesucht|vertretung|jeden\s+tag|täglich|jede\s+woche|wöchentlich|regelmäßig|dauerhaft/i;
export const noteStops = (text: string) => STOP.test(text);
export const noteHints = (text: string) => STAFF.test(text);
