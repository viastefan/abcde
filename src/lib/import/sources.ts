/**
 * Quellen der Daten-Übernahme — ehrlich nach Weg und Stand (13.12.2026).
 *
 * way:
 *   "datei"  — Export der Quelle als CSV/XLSX hochladen (Preset ordnet zu)
 *   "feed"   — offizielle iCal-Adresse bzw. .ics-Datei der Quelle
 *   "schifta"— Stundellos eigene Wege (MCP-Werkzeug, signierter Webhook)
 * status:
 *   "bereit"       — funktioniert in Stundello, getestet
 *   "braucht-zugang" — offizielle Schnittstelle existiert laut Anbieter,
 *                     die direkte Anbindung braucht einen Zugang, den
 *                     Stundello noch nicht hat (steht in `missing`).
 *                     Bis dahin läuft die Übernahme über die Datei.
 * Nirgends wird eine Verbindung behauptet, die nicht läuft.
 */
export type ImportSource = {
  id: string;
  label: string;
  group: "planung" | "kalender" | "lohn" | "hr" | "schifta";
  way: "datei" | "feed" | "schifta";
  status: "bereit" | "braucht-zugang";
  data: string;
  /** Kurzer Weg für den Kunden (einfache Sprache). */
  how: string;
  /** Was für eine direkte Anbindung noch fehlt (nur bei braucht-zugang). */
  missing?: string;
  preset?: string;
};

export const IMPORT_SOURCES: ImportSource[] = [
  {
    id: "bild",
    label: "Screenshots, Fotos und PDF",
    group: "schifta",
    way: "schifta",
    status: "bereit",
    data: "Alles, was lesbar ist",
    how: "Aus jeder App: Bildschirmfoto machen, hineinziehen, kurz prüfen.",
  },
  {
    id: "pland",
    label: "Pland",
    group: "planung",
    way: "datei",
    status: "bereit",
    data: "Mitarbeiter, Objekte, Dienste",
    how: "Listen als Excel oder CSV exportieren, oder Screenshots schicken.",
    preset: "pland",
  },
  {
    id: "shyftplan",
    label: "shyftplan",
    group: "planung",
    way: "datei",
    status: "braucht-zugang",
    data: "Mitarbeiter, Schichten",
    how: "Export als CSV hochladen.",
    missing: "API-Schlüssel deines shyftplan-Kontos und Freigabe des Herstellers",
    preset: "shyftplan",
  },
  {
    id: "papershift",
    label: "Papershift",
    group: "planung",
    way: "datei",
    status: "braucht-zugang",
    data: "Mitarbeiter, Schichten",
    how: "Export als CSV oder Excel hochladen.",
    missing: "API-Token deines Papershift-Kontos",
    preset: "papershift",
  },
  {
    id: "zeit",
    label: "Crewmeister, Clockodo, ZEP, Toggl",
    group: "planung",
    way: "datei",
    status: "braucht-zugang",
    data: "Frühere Arbeitszeiten",
    how: "Zeiten als CSV exportieren und als „Frühere Zeiten“ hochladen.",
    missing: "API-Schlüssel des jeweiligen Kontos",
    preset: "zeit",
  },
  {
    id: "kalender",
    label: "Google, Outlook, Apple Kalender",
    group: "kalender",
    way: "feed",
    status: "bereit",
    data: "Termine werden Einsätze",
    how: "Die private iCal-Adresse des Kalenders einfügen oder die .ics-Datei hochladen.",
    preset: "kalender",
  },
  {
    id: "datev",
    label: "DATEV, Lexoffice, sevDesk",
    group: "lohn",
    way: "datei",
    status: "braucht-zugang",
    data: "Mitarbeiter-Stammdaten, Stundensätze",
    how: "Stammdaten als CSV exportieren und hochladen.",
    missing: "Entwickler-Konto bzw. Partner-Freigabe beim Anbieter",
    preset: "datev",
  },
  {
    id: "personio",
    label: "Personio",
    group: "hr",
    way: "datei",
    status: "braucht-zugang",
    data: "Mitarbeiter-Stammdaten",
    how: "Mitarbeiterliste exportieren und hochladen.",
    missing: "API-Zugangsdaten (Client-ID und Secret) deines Personio-Kontos",
    preset: "personio",
  },
  {
    id: "mcp",
    label: "Deine KI (MCP)",
    group: "schifta",
    way: "schifta",
    status: "bereit",
    data: "Mitarbeiter, Kunden, Objekte, Pläne, Aufgaben",
    how: "Deine KI spielt Listen über das Werkzeug „stundello_import“ ein, mit derselben Prüfung wie hier.",
  },
];
