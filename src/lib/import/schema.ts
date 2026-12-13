/**
 * Was übernommen werden kann (Daten-Übernahme, 13.12.2026): je Art die
 * Felder, ihre Pflicht und die Spalten-Namen, unter denen sie in
 * Exporten typischerweise stehen. Presets (Pland, shyftplan, …) sind
 * reine Konfiguration — eine neue Quelle ist ein neuer Eintrag in
 * PRESETS, kein neuer Code.
 *
 * Ehrlich: Die Spalten der Pland- und Fremd-Presets sind ANNAHMEN über
 * typische Export-Kopfzeilen (keine veröffentlichte Feldliste gefunden).
 * Darum läuft jede Datei zusätzlich durch die Kopfzeilen-Erkennung,
 * und jede Spalte lässt sich von Hand zuordnen.
 */

export type ImportKind = "employees" | "customers" | "sites" | "schedule" | "tasks" | "times";

export const KIND_ORDER: ImportKind[] = ["employees", "customers", "sites", "schedule", "tasks", "times"];

export const KIND_LABEL: Record<ImportKind, string> = {
  employees: "Mitarbeiter",
  customers: "Kunden",
  sites: "Objekte",
  schedule: "Pläne",
  tasks: "Aufgaben",
  times: "Frühere Zeiten",
};

export const KIND_HINT: Record<ImportKind, string> = {
  employees: "Name, E-Mail, Telefon",
  customers: "Firma, Ansprechpartner, Adresse",
  sites: "Name, Adresse, Bereiche",
  schedule: "Datum, Zeit, Person, Objekt",
  tasks: "Aufgabe, Objekt, Tage",
  times: "Archiv, optional",
};

export type FieldDef = {
  key: string;
  label: string;
  required?: boolean;
  /** Spalten-Namen in Exporten (klein, ohne Sonderzeichen verglichen). */
  aliases: string[];
  example: string;
};

export const FIELDS: Record<ImportKind, FieldDef[]> = {
  employees: [
    { key: "name", label: "Name", required: true, aliases: ["name", "mitarbeiter", "vollername", "anzeigename", "mitarbeitername"], example: "Kerstin Weber" },
    { key: "firstName", label: "Vorname", aliases: ["vorname", "firstname", "first name"], example: "" },
    { key: "lastName", label: "Nachname", aliases: ["nachname", "lastname", "last name", "familienname"], example: "" },
    { key: "email", label: "E-Mail", required: true, aliases: ["email", "e-mail", "mail", "emailadresse", "e-mail-adresse"], example: "kerstin@beispiel.de" },
    { key: "phone", label: "Telefon", aliases: ["telefon", "mobil", "handy", "phone", "mobilnummer", "telefonnummer"], example: "0170 1234567" },
    { key: "role", label: "Rolle", aliases: ["rolle", "role", "position", "berechtigung"], example: "Mitarbeiter" },
    { key: "qualifications", label: "Fähigkeiten", aliases: ["qualifikationen", "qualifikation", "fahigkeiten", "skills", "kenntnisse", "tags"], example: "Fenster, Büro" },
    { key: "startDate", label: "Eintritt", aliases: ["eintritt", "eintrittsdatum", "startdatum", "beschaftigtseit", "start date"], example: "01.03.2024" },
    { key: "weeklyHours", label: "Wochenstunden", aliases: ["wochenstunden", "vertragsstunden", "sollstunden", "stundenprowoche", "pensum", "weekly hours"], example: "20" },
    { key: "hourlyRate", label: "Stundenlohn", aliases: ["stundenlohn", "lohn", "stundensatz", "hourly rate"], example: "14,50" },
  ],
  customers: [
    { key: "name", label: "Firma", required: true, aliases: ["firma", "kunde", "kundenname", "auftraggeber", "unternehmen", "name", "company"], example: "Praxis Dr. Sommer" },
    { key: "contact", label: "Ansprechpartner", aliases: ["ansprechpartner", "kontakt", "kontaktperson", "contact"], example: "Dr. Anna Sommer" },
    { key: "email", label: "E-Mail", aliases: ["email", "e-mail", "mail"], example: "praxis@beispiel.de" },
    { key: "phone", label: "Telefon", aliases: ["telefon", "phone", "tel"], example: "089 123456" },
    { key: "street", label: "Straße", aliases: ["strasse", "straße", "adresse", "street", "strasseundhausnummer"], example: "Lindenweg 4" },
    { key: "zip", label: "PLZ", aliases: ["plz", "postleitzahl", "zip"], example: "80331" },
    { key: "city", label: "Ort", aliases: ["ort", "stadt", "city"], example: "München" },
  ],
  sites: [
    { key: "name", label: "Objekt", required: true, aliases: ["objekt", "objektname", "name", "standort", "einsatzort", "object"], example: "Praxis Dr. Sommer" },
    { key: "street", label: "Straße", aliases: ["strasse", "straße", "adresse", "street", "objektadresse"], example: "Lindenweg 4" },
    { key: "zip", label: "PLZ", required: true, aliases: ["plz", "postleitzahl", "zip"], example: "80331" },
    { key: "city", label: "Ort", aliases: ["ort", "stadt", "city"], example: "München" },
    { key: "customer", label: "Kunde", aliases: ["kunde", "auftraggeber", "kundenname", "customer", "objektgruppe"], example: "Praxis Dr. Sommer" },
    { key: "areas", label: "Bereiche", aliases: ["bereiche", "bereich", "raume", "räume", "areas"], example: "Wartezimmer, Empfang, Sanitär" },
    { key: "checklist", label: "Checkliste", aliases: ["checkliste", "leistungen", "leistungsverzeichnis", "tatigkeiten"], example: "Boden wischen; Spiegel putzen" },
    { key: "radius", label: "Radius (m)", aliases: ["radius", "umkreis"], example: "200" },
  ],
  schedule: [
    { key: "date", label: "Datum", required: true, aliases: ["datum", "tag", "date", "dienstdatum", "schichtdatum"], example: "15.12.2026" },
    { key: "start", label: "Beginn", required: true, aliases: ["beginn", "start", "von", "startzeit", "anfang", "dienstbeginn", "schichtbeginn"], example: "07:00" },
    { key: "end", label: "Ende", aliases: ["ende", "bis", "endzeit", "dienstende", "schichtende"], example: "10:30" },
    { key: "employee", label: "Mitarbeiter", required: true, aliases: ["mitarbeiter", "name", "mitarbeiteremail", "email", "e-mail", "person", "teilnehmer", "employee"], example: "kerstin@beispiel.de" },
    { key: "site", label: "Objekt", aliases: ["objekt", "standort", "einsatzort", "ort", "objektname", "object"], example: "Praxis Dr. Sommer" },
    { key: "title", label: "Aufgabe", aliases: ["aufgabe", "titel", "tatigkeit", "dienst", "schicht", "bezeichnung", "title"], example: "Unterhaltsreinigung" },
  ],
  tasks: [
    { key: "title", label: "Aufgabe", required: true, aliases: ["aufgabe", "titel", "tatigkeit", "bezeichnung", "leistung", "title"], example: "Unterhaltsreinigung" },
    { key: "site", label: "Objekt", required: true, aliases: ["objekt", "standort", "einsatzort", "objektname"], example: "Praxis Dr. Sommer" },
    { key: "areas", label: "Bereiche", aliases: ["bereiche", "bereich", "raume", "räume"], example: "Wartezimmer, Sanitär" },
    { key: "employee", label: "Mitarbeiter", required: true, aliases: ["mitarbeiter", "email", "e-mail", "zustandig", "person"], example: "kerstin@beispiel.de" },
    { key: "date", label: "Datum / ab", aliases: ["datum", "ab", "startdatum", "fallig", "date"], example: "15.12.2026" },
    { key: "time", label: "Uhrzeit", aliases: ["uhrzeit", "zeit", "beginn", "start"], example: "07:00" },
    { key: "weekdays", label: "Wochentage", aliases: ["wochentage", "tage", "wiederholung", "rhythmus", "intervall"], example: "Mo, Mi, Fr" },
  ],
  times: [
    { key: "date", label: "Datum", required: true, aliases: ["datum", "tag", "date"], example: "02.12.2026" },
    { key: "start", label: "Beginn", required: true, aliases: ["beginn", "start", "von", "kommen", "startzeit"], example: "07:00" },
    { key: "end", label: "Ende", required: true, aliases: ["ende", "bis", "gehen", "endzeit"], example: "10:15" },
    { key: "pause", label: "Pause (Min.)", aliases: ["pause", "pausen", "pauseminuten", "pausenzeit", "break"], example: "15" },
    { key: "employee", label: "Mitarbeiter", required: true, aliases: ["mitarbeiter", "name", "email", "e-mail", "person"], example: "kerstin@beispiel.de" },
    { key: "site", label: "Objekt", aliases: ["objekt", "standort", "einsatzort", "projekt", "kunde"], example: "Praxis Dr. Sommer" },
  ],
};

/** Normalform eines Spalten-Namens für den Vergleich. */
export function normHeader(value: string): string {
  return value
    .toLowerCase()
    .replace(/ä/g, "a")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-/g, "");
}

export type Preset = {
  id: string;
  label: string;
  /** Zusätzliche Spalten-Namen je Art und Feld (zu den allgemeinen Aliassen). */
  columns: Partial<Record<ImportKind, Record<string, string[]>>>;
  /** Erkennungs-Merkmale: kommen diese Spalten vor, ist es wohl diese Quelle. */
  signature: string[];
  /** Ehrlicher Hinweis zur Herkunft der Spaltennamen. */
  note: string;
};

export const PRESETS: Preset[] = [
  {
    id: "pland",
    label: "Planungs-Export",
    signature: ["personalnummer", "objektnummer", "dienstbeginn", "objektgruppe"],
    columns: {
      employees: {
        firstName: ["vorname"],
        lastName: ["nachname"],
        email: ["e-mail", "emailadresse"],
        phone: ["mobilnummer", "telefon mobil"],
        startDate: ["eintrittsdatum"],
        weeklyHours: ["vertragsstunden", "sollstunden woche"],
        qualifications: ["qualifikationen"],
      },
      sites: {
        name: ["objektbezeichnung", "objektname"],
        customer: ["objektgruppe", "kunde"],
        street: ["strasse"],
        areas: ["bereiche"],
        checklist: ["leistungsverzeichnis"],
      },
      schedule: {
        date: ["dienstdatum"],
        start: ["dienstbeginn"],
        end: ["dienstende"],
        employee: ["mitarbeiter e-mail", "mitarbeiter"],
        site: ["objektbezeichnung", "objekt"],
        title: ["dienst", "tatigkeit"],
      },
      tasks: { title: ["leistung"], site: ["objektbezeichnung"], weekdays: ["rhythmus"] },
    },
    note: "Spalten nach typischen Planungs-Exporten angenommen — nicht vom Hersteller bestätigt. Abweichende Spalten ordnest du unten zu.",
  },
  {
    id: "shyftplan",
    label: "shyftplan",
    signature: ["schichtplan", "arbeitsbereich", "schichtbeginn"],
    columns: {
      schedule: { start: ["schichtbeginn"], end: ["schichtende"], site: ["arbeitsbereich", "standort"], title: ["position"] },
      employees: { weeklyHours: ["wochenstunden"] },
    },
    note: "Spalten nach typischen shyftplan-CSV-Exporten angenommen.",
  },
  {
    id: "papershift",
    label: "Papershift",
    signature: ["arbeitsbereich", "schichtart"],
    columns: { schedule: { site: ["arbeitsbereich", "standort"], title: ["schichtart"] } },
    note: "Spalten nach typischen Papershift-Exporten angenommen.",
  },
  {
    id: "zeit",
    label: "Crewmeister, Clockodo, ZEP, Toggl",
    signature: ["kommen", "gehen", "dauer"],
    columns: { times: { start: ["kommen", "start time"], end: ["gehen", "end time"], site: ["projekt", "kunde", "project", "client"] } },
    note: "Zeit-Exporte dieser Tools liefern Datum, Beginn, Ende, Person und Projekt — die Spalten werden darüber erkannt.",
  },
  {
    id: "personio",
    label: "Personio",
    signature: ["personio", "employment", "hire date", "supervisor"],
    columns: {
      employees: {
        firstName: ["first name", "vorname"],
        lastName: ["last name", "nachname"],
        startDate: ["hire date", "eintrittsdatum"],
        weeklyHours: ["weekly working hours", "wochenarbeitsstunden"],
        role: ["position"],
      },
    },
    note: "Personio-Mitarbeiterexport (CSV/XLSX) — die Personio-API braucht einen Zugang deiner Firma und ist hier noch nicht angebunden.",
  },
  {
    id: "datev",
    label: "DATEV, Lexoffice, sevDesk",
    signature: ["personalnummer", "stundenlohn", "kostenstelle"],
    columns: { employees: { hourlyRate: ["stundenlohn", "lohnsatz"], startDate: ["eintritt"] } },
    note: "Stammdaten-Export als CSV/XLSX. Der Lohn-Export Richtung Lohnbüro bleibt unverändert.",
  },
  {
    id: "kalender",
    label: "Kalender (Google, Outlook, Apple)",
    signature: ["teilnehmer", "titel"],
    columns: {
      schedule: { date: ["datum"], start: ["start"], end: ["ende"], title: ["titel"], site: ["ort"], employee: ["teilnehmer"] },
    },
    note: "Termine aus einer .ics-Datei oder einer iCal-Adresse: Titel wird Aufgabe, Ort wird Objekt, Teilnehmer wird Mitarbeiter.",
  },
  {
    id: "excel",
    label: "Excel allgemein",
    signature: [],
    columns: {},
    note: "Spalten werden über ihre Namen erkannt; alles Weitere ordnest du zu.",
  },
];

export type Mapping = Record<string, number | null>;

/** Erkennt die wahrscheinliche Quelle aus der Kopfzeile. */
export function detectPreset(headers: string[]): string {
  const norm = headers.map(normHeader);
  let best = { id: "excel", score: 0 };
  for (const p of PRESETS) {
    const score = p.signature.filter((s) => norm.includes(normHeader(s))).length;
    if (score > best.score) best = { id: p.id, score };
  }
  return best.id;
}

/** Erkennt die wahrscheinliche Daten-Art aus der Kopfzeile. */
export function detectKind(headers: string[]): ImportKind {
  const norm = headers.map(normHeader);
  let best: { kind: ImportKind; score: number } = { kind: "employees", score: -1 };
  for (const kind of KIND_ORDER) {
    let score = 0;
    for (const f of FIELDS[kind]) {
      if (f.aliases.some((a) => norm.includes(normHeader(a)))) score += f.required ? 2 : 1;
    }
    if (score > best.score) best = { kind, score };
  }
  return best.kind;
}

/** Automatische Zuordnung: Preset-Spalten zuerst, dann allgemeine Aliasse. */
export function autoMap(kind: ImportKind, headers: string[], presetId: string): Mapping {
  const norm = headers.map(normHeader);
  const preset = PRESETS.find((p) => p.id === presetId);
  const used = new Set<number>();
  const mapping: Mapping = {};
  const tryFind = (names: string[]) => {
    for (const n of names) {
      const i = norm.indexOf(normHeader(n));
      if (i >= 0 && !used.has(i)) return i;
    }
    return -1;
  };
  for (const f of FIELDS[kind]) {
    let idx = tryFind(preset?.columns[kind]?.[f.key] || []);
    if (idx < 0) idx = tryFind([f.label, ...f.aliases]);
    mapping[f.key] = idx >= 0 ? idx : null;
    if (idx >= 0) used.add(idx);
  }
  // Name aus Vor- + Nachname erlaubt: dann ist „name" nicht zwingend.
  return mapping;
}

/** Fehlende Pflichtfelder einer Zuordnung (leer = gültig). */
export function missingRequired(kind: ImportKind, mapping: Mapping): string[] {
  return FIELDS[kind]
    .filter((f) => f.required && (mapping[f.key] === null || mapping[f.key] === undefined))
    .filter((f) => !(kind === "employees" && f.key === "name" && mapping.firstName != null && mapping.lastName != null))
    .map((f) => f.label);
}

/** Vorlage: Kopfzeile + eine Beispielzeile. */
export function templateRows(kind: ImportKind): string[][] {
  const fields = FIELDS[kind].filter((f) => !(kind === "employees" && (f.key === "firstName" || f.key === "lastName")));
  return [fields.map((f) => f.label), fields.map((f) => f.example)];
}
