/**
 * Admin-Eingabe → Schichtplan (regelbasiertes Parsing, ehrlich gelabelt).
 * Beispiel: „Anna arbeitet Mo bis Fr von 8 bis 16 Uhr im Fitnessstudio"
 * Bis ein ANTHROPIC_API_KEY im Projekt ist, wertet diese Heuristik den Text
 * aus — jede erkannte Aktion wird dem Admin als VORSCHAU gezeigt und erst
 * nach seiner Bestätigung gespeichert. Nichts wird still angelegt.
 */

export type TeamMemberLite = { name: string; email: string };

export type ParsedPlan = {
  member: TeamMemberLite | null;
  /** 0 = Montag … 6 = Sonntag */
  weekdays: number[];
  startTime: string; // "HH:MM"
  endTime: string; // "HH:MM"
  /** Einsatzort / Titel, z. B. „Fitnessstudio" */
  location?: string;
  /** Konkrete Termine der nächsten 4 Wochen */
  dates: string[]; // YYYY-MM-DD
  problems: string[];
};

const DAY_TOKENS: Record<string, number> = {
  mo: 0, montag: 0, montags: 0,
  di: 1, dienstag: 1, dienstags: 1,
  mi: 2, mittwoch: 2, mittwochs: 2,
  do: 3, donnerstag: 3, donnerstags: 3,
  fr: 4, freitag: 4, freitags: 4,
  sa: 5, samstag: 5, samstags: 5, sonnabend: 5,
  so: 6, sonntag: 6, sonntags: 6,
};

export const WEEKDAY_LABEL = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function parseTimeToken(raw: string): string | null {
  const m = /^(\d{1,2})(?:[:.](\d{2}))?$/.exec(raw.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return `${pad(h)}:${pad(min)}`;
}

function extractWeekdays(text: string): number[] {
  const lower = ` ${text.toLowerCase()} `;
  if (/werktags|wochentags/.test(lower)) return [0, 1, 2, 3, 4];
  if (/täglich|jeden tag|alle tage/.test(lower)) return [0, 1, 2, 3, 4, 5, 6];
  if (/wochenende/.test(lower)) return [5, 6];

  // Bereich „Mo bis Fr" / „montags bis freitags" / „Mo–Fr"
  const range = /(mo|di|mi|do|fr|sa|so|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|sonnabend)s?\s*(?:bis|–|-)\s*(mo|di|mi|do|fr|sa|so|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|sonnabend)s?\b/.exec(lower);
  if (range) {
    const from = DAY_TOKENS[range[1]];
    const to = DAY_TOKENS[range[2]];
    if (from !== undefined && to !== undefined && to >= from) {
      return Array.from({ length: to - from + 1 }, (_, i) => from + i);
    }
  }
  // Einzelne Tage (auch Listen „Mo, Mi und Fr")
  const found = new Set<number>();
  for (const [token, idx] of Object.entries(DAY_TOKENS)) {
    const re = new RegExp(`(^|[\\s,])${token}s?(?=[\\s,.]|$)`);
    if (re.test(lower)) found.add(idx);
  }
  return [...found].sort((a, b) => a - b);
}

function nextDates(weekdays: number[], weeks = 4): string[] {
  const out: string[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let offset = 0; offset < weeks * 7; offset++) {
    const d = new Date(today);
    d.setDate(d.getDate() + offset);
    const idx = (d.getDay() + 6) % 7; // Montag = 0
    if (weekdays.includes(idx)) {
      out.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`);
    }
  }
  return out;
}

/** Mitarbeiter über den Vornamen im Text finden (Genitiv „Annas" zählt mit). */
export function findMember(text: string, members: TeamMemberLite[]): TeamMemberLite | null {
  for (const m of members) {
    const first = m.name.split(" ")[0];
    if (first && new RegExp(`(^|\\s)${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?(?=\\s|$|:)`, "i").test(text)) {
      return m;
    }
  }
  return null;
}

export function parseAdminText(raw: string, members: TeamMemberLite[]): ParsedPlan {
  const problems: string[] = [];
  const text = raw.trim();

  // Mitarbeiter über den Vornamen finden.
  const member = findMember(text, members);
  if (!member) problems.push("Kein Mitarbeiter erkannt — bitte mit dem Vornamen beginnen (z. B. „Anna arbeitet …“).");

  // Zeiten: „von 8 bis 16 Uhr", „8:30–16:30", „von 8 bis 16"
  let startTime: string | null = null;
  let endTime: string | null = null;
  const timeRange = /(?:von\s+)?(\d{1,2}(?:[:.]\d{2})?)\s*(?:bis|–|-)\s*(\d{1,2}(?:[:.]\d{2})?)\s*(?:uhr)?/i.exec(text);
  if (timeRange) {
    startTime = parseTimeToken(timeRange[1]);
    endTime = parseTimeToken(timeRange[2]);
  }
  if (!startTime || !endTime) problems.push("Keine Zeitspanne erkannt — z. B. „von 8 bis 16 Uhr“.");

  const weekdays = extractWeekdays(text);
  if (!weekdays.length) problems.push("Keine Wochentage erkannt — z. B. „Mo bis Fr“.");

  // Einsatzort: nach „im / in / beim / bei" am Satzende.
  let location: string | undefined;
  const loc = /\b(?:im|in|beim|bei)\s+([A-Za-zÄÖÜäöüß0-9 .&/-]{2,60})$/i.exec(text);
  if (loc) location = loc[1].trim().replace(/\.$/, "");

  return {
    member,
    weekdays,
    startTime: startTime || "",
    endTime: endTime || "",
    location,
    dates: weekdays.length ? nextDates(weekdays) : [],
    problems,
  };
}

/* ── Aufgaben-Parsing (Composer) ─────────────────────────────────────────
   Beispiele:
   • „Erstelle eine Aufgabe für Anna: Bad putzen mit Klo, Waschbecken und Boden"
   • „Aufgabe für Anna: Küche reinigen — Herd, Spüle, Boden"
   • „Anna soll morgen das Bad putzen: Klo, Fenster und Müll"
   Erkannt werden Person, Titel, Bereiche (mit Icon-Vorschlag) und der
   Tag (heute/morgen/Wochentag). Wie beim Schichtplan gilt: Alles ist
   eine VORSCHAU, gespeichert wird erst nach Bestätigung des Admins. */

import { suggestTaskIcon } from "./taskicons";

export type ParsedTaskArea = { label: string; icon: string };

export type ParsedTask = {
  member: TeamMemberLite | null;
  title: string;
  areas: ParsedTaskArea[];
  /** YYYY-MM-DD */
  date: string;
  problems: string[];
};

/** Enthält der Text eine Aufgaben-Absicht? */
export function looksLikeTask(text: string): boolean {
  return /aufgabe/i.test(text) || (/:\s*[^:]{3,}$/.test(text) && /\b(soll|putzen|reinigen|erledigen)\b/i.test(text));
}

function dateStrOf(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function extractTaskDate(text: string): { date: string; rest: string } {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (/\bmorgen\b/i.test(text)) {
    const d = new Date(today);
    d.setDate(d.getDate() + 1);
    return { date: dateStrOf(d), rest: text.replace(/\bmorgen\b/i, " ") };
  }
  if (/\bheute\b/i.test(text)) {
    return { date: dateStrOf(today), rest: text.replace(/\bheute\b/i, " ") };
  }
  // Wochentag → nächstes Vorkommen (heute zählt, wenn er passt).
  const lower = ` ${text.toLowerCase()} `;
  for (const [token, idx] of Object.entries(DAY_TOKENS)) {
    if (new RegExp(`(^|[\\s,])${token}s?(?=[\\s,.]|$)`).test(lower)) {
      const d = new Date(today);
      const todayIdx = (d.getDay() + 6) % 7;
      d.setDate(d.getDate() + ((idx - todayIdx + 7) % 7));
      return { date: dateStrOf(d), rest: text.replace(new RegExp(`\\b${token}s?\\b`, "i"), " ") };
    }
  }
  return { date: dateStrOf(today), rest: text };
}

function cleanAreaLabel(raw: string): string {
  const label = raw.replace(/^[\s,·•–—-]+/, "").replace(/[\s.]+$/, "").trim();
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : "";
}

export function parseTaskText(raw: string, members: TeamMemberLite[]): ParsedTask {
  const problems: string[] = [];
  const member = findMember(raw, members);
  if (!member) problems.push("Keine Person erkannt — bitte den Vornamen nennen (z. B. „Aufgabe für Anna: …“).");

  const { date, rest } = extractTaskDate(raw);
  let work = ` ${rest} `;
  // Person + Befehls-Füllwörter entfernen.
  if (member) {
    const first = member.name.split(" ")[0].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    work = work.replace(new RegExp(`\\b${first}\\b`, "i"), " ");
  }
  work = work
    .replace(/\b(erstelle|erstellen|lege|legen|leg|mach|machen|neue|neuer|neues|bitte|soll|sollte)\b/gi, " ")
    .replace(/\baufgabe\b/gi, " ")
    .replace(/\bfür\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Titel | Bereiche trennen: Doppelpunkt, Gedankenstrich oder „mit".
  let titlePart = work;
  let areasPart = "";
  const colon = work.indexOf(":");
  if (colon >= 0) {
    titlePart = work.slice(0, colon);
    areasPart = work.slice(colon + 1);
  } else {
    const dash = work.split(/\s+[—–]\s+/);
    if (dash.length > 1) {
      titlePart = dash[0];
      areasPart = dash.slice(1).join(" ");
    } else {
      const mit = work.split(/\s+mit\s+/i);
      if (mit.length > 1) {
        titlePart = mit[0];
        areasPart = mit.slice(1).join(" ");
      }
    }
  }
  // Artikel am Titelanfang („das Bad putzen") entfernen.
  const title = titlePart.replace(/^(das|die|den|dem|ein|eine|einen)\s+/i, "").trim();
  const finalTitle = title ? title.charAt(0).toUpperCase() + title.slice(1) : "";
  if (!finalTitle) problems.push("Kein Aufgabentitel erkannt — z. B. „Bad putzen“.");

  const areas: ParsedTaskArea[] = areasPart
    .split(/[,·•]/)
    .flatMap((part) => part.split(/\s+und\s+/i))
    .map(cleanAreaLabel)
    .filter(Boolean)
    .slice(0, 12)
    .map((label) => ({ label, icon: suggestTaskIcon(label) }));
  if (!areas.length) {
    problems.push("Keine Bereiche erkannt — nach dem Titel mit Doppelpunkt aufzählen, z. B. „…: Klo, Waschbecken, Boden“.");
  }

  return { member, title: finalTitle, areas, date, problems };
}

/* ── Einladungs-Parsing (Composer) ───────────────────────────────────────
   Beispiel: „Lade max@firma.de ein" / „Mitarbeiter einladen: max@firma.de"
   Erkannt wird nur die E-Mail-Adresse — versendet wird erst nach
   Bestätigung, und der Versand-Status bleibt ehrlich (ohne Mail-Schlüssel
   „ausstehend", wie überall in der App). */

export type ParsedInvite = {
  email: string | null;
  problems: string[];
};

/** Enthält der Text eine Einladungs-Absicht? („Lade max@firma.de ein" zählt.) */
export function looksLikeInvite(text: string): boolean {
  if (!/[^\s@]+@[^\s@]+\.[^\s@]+/.test(text)) return false;
  return /einlad/i.test(text) || /\blade\b/i.test(text);
}

export function parseInviteText(raw: string): ParsedInvite {
  const problems: string[] = [];
  const match = /[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}/.exec(raw);
  const email = match ? match[0].replace(/[.,;:]+$/, "").toLowerCase() : null;
  if (!email) problems.push("Keine E-Mail-Adresse erkannt — z. B. „Lade max@firma.de ein“.");
  return { email, problems };
}

/* ── Schicht-Änderungs-Parsing (Composer) ────────────────────────────────
   Beispiele:
   • „Ändere Annas Schicht am Freitag auf 9 bis 17 Uhr"
   • „Annas Einsatz morgen auf 7:30 bis 15:30 verschieben"
   • „Streiche Annas Schicht am Freitag"
   Erkannt werden Person, Tag und (bei Änderung) die neue Zeitspanne.
   Welcher konkrete Einsatz gemeint ist, löst die Vorschau per Abgleich
   mit dem Team-Kalender auf — geändert wird erst nach Bestätigung. */

export type ParsedShiftChange = {
  member: TeamMemberLite | null;
  /** YYYY-MM-DD */
  date: string;
  mode: "update" | "delete";
  startTime: string;
  endTime: string;
  problems: string[];
};

/** Enthält der Text eine Änderungs-/Streich-Absicht für eine Schicht? */
export function looksLikeShiftChange(text: string): boolean {
  return (
    /(änder|verschieb|korrigier|verleg|streich|lösch|absag)/i.test(text) &&
    /(schicht|einsatz|dienst)/i.test(text)
  );
}

export function parseShiftChangeText(raw: string, members: TeamMemberLite[]): ParsedShiftChange {
  const problems: string[] = [];
  const mode: "update" | "delete" = /(streich|lösch|absag)/i.test(raw) ? "delete" : "update";
  const member = findMember(raw, members);
  if (!member) problems.push("Kein Mitarbeiter erkannt — bitte den Vornamen nennen (z. B. „Ändere Annas Schicht …“).");

  const { date } = extractTaskDate(raw);

  let startTime = "";
  let endTime = "";
  if (mode === "update") {
    const timeRange = /(?:auf\s+)?(\d{1,2}(?:[:.]\d{2})?)\s*(?:bis|–|-)\s*(\d{1,2}(?:[:.]\d{2})?)\s*(?:uhr)?/i.exec(raw);
    if (timeRange) {
      startTime = parseTimeToken(timeRange[1]) || "";
      endTime = parseTimeToken(timeRange[2]) || "";
    }
    if (!startTime || !endTime) {
      problems.push("Keine neue Zeitspanne erkannt — z. B. „auf 9 bis 17 Uhr“.");
    }
  }

  return { member, date, mode, startTime, endTime, problems };
}

/* ── Stufe 2 (Masterprompt Kapitel 9.1–9.3): Abwesenheit, Tausch,
   Verfügbarkeit — für ALLE Nutzer, nicht nur Admins. Wie überall gilt:
   erkannt wird nur eine VORSCHAU; gespeichert wird erst nach
   Bestätigung, auf den bestehenden Endpunkten. ─────────────────────── */

import type { AbsenceKind } from "./types";

const MONTH_NAMES: Record<string, number> = {
  januar: 0, februar: 1, märz: 2, maerz: 2, april: 3, mai: 4, juni: 5,
  juli: 6, august: 7, september: 8, oktober: 9, november: 10, dezember: 11,
};
const MONTH_RE = Object.keys(MONTH_NAMES).join("|");

function ymd(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Jahr ehrlich wählen: Liegt das Bereichs-Ende in der Vergangenheit, ist das nächste Jahr gemeint. */
function withYear(month: number, day: number, refEnd?: { month: number; day: number }): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const endRef = refEnd || { month, day };
  let year = today.getFullYear();
  const endThisYear = new Date(year, endRef.month, endRef.day);
  if (endThisYear.getTime() < today.getTime()) year += 1;
  return ymd(new Date(year, month, day));
}

/**
 * Datumsbereich aus Fließtext: „vom 12. bis 16. Januar", „vom 12.01. bis
 * 16.01.", „vom 12. Januar bis 16. Januar", „12. bis 16. Januar".
 * Einzel-Datum: „am 12. Januar" / „12.01." — dann ist from = to.
 */
export function extractDateRange(text: string): { from: string; to: string } | null {
  const lower = text.toLowerCase();
  // A) Tag bis Tag + Monatsname am Ende: „12. bis 16. januar"
  let m = new RegExp(`(\\d{1,2})\\.?\\s*(?:bis|–|-)\\s*(\\d{1,2})\\.?\\s*(${MONTH_RE})`).exec(lower);
  if (m) {
    const month = MONTH_NAMES[m[3]];
    const d1 = Number(m[1]);
    const d2 = Number(m[2]);
    if (d1 >= 1 && d1 <= 31 && d2 >= d1 && d2 <= 31) {
      return { from: withYear(month, d1, { month, day: d2 }), to: withYear(month, d2) };
    }
  }
  // B) Numerisch: „12.01. bis 16.01." / „12.1. bis 16.1."
  m = /(\d{1,2})\.(\d{1,2})\.?\s*(?:bis|–|-)\s*(\d{1,2})\.(\d{1,2})\.?/.exec(lower);
  if (m) {
    const mo1 = Number(m[2]) - 1;
    const mo2 = Number(m[4]) - 1;
    const d1 = Number(m[1]);
    const d2 = Number(m[3]);
    if (mo1 >= 0 && mo1 <= 11 && mo2 >= mo1 && mo2 <= 11 && d1 >= 1 && d1 <= 31 && d2 >= 1 && d2 <= 31) {
      return { from: withYear(mo1, d1, { month: mo2, day: d2 }), to: withYear(mo2, d2) };
    }
  }
  // C) Monatsname an beiden Daten: „12. januar bis 16. januar"
  m = new RegExp(`(\\d{1,2})\\.?\\s*(${MONTH_RE})\\s*(?:bis|–|-)\\s*(\\d{1,2})\\.?\\s*(${MONTH_RE})`).exec(lower);
  if (m) {
    const mo1 = MONTH_NAMES[m[2]];
    const mo2 = MONTH_NAMES[m[4]];
    const d1 = Number(m[1]);
    const d2 = Number(m[3]);
    if (d1 >= 1 && d1 <= 31 && d2 >= 1 && d2 <= 31 && (mo2 > mo1 || (mo2 === mo1 && d2 >= d1))) {
      return { from: withYear(mo1, d1, { month: mo2, day: d2 }), to: withYear(mo2, d2) };
    }
  }
  // D) Einzel-Datum mit Monatsname oder numerisch: „am 12. januar" / „12.01."
  m = new RegExp(`(\\d{1,2})\\.?\\s*(${MONTH_RE})`).exec(lower);
  if (m) {
    const day = withYear(MONTH_NAMES[m[2]], Number(m[1]));
    return { from: day, to: day };
  }
  m = /(\d{1,2})\.(\d{1,2})\.(\s|$|,)/.exec(lower);
  if (m) {
    const day = withYear(Number(m[2]) - 1, Number(m[1]));
    return { from: day, to: day };
  }
  return null;
}

/* ── 9.1 Abwesenheit beantragen + (Admin) entscheiden ───────────────────
   • „Beantrage Urlaub vom 12. bis 16. Januar"
   • „Melde mich morgen krank"
   • „Ich bin am Freitag krank"
   • Admin: „Genehmige Annas Urlaub" / „Lehne Annas Antrag ab"
   Anträge laufen über das EIGENE Konto — nennt jemand eine andere
   Person, zeigt die Vorschau das ehrlich an statt still umzubiegen. */

export type ParsedAbsence = {
  mode: "create" | "decide";
  kind: AbsenceKind | null;
  /** Bei decide: wessen Antrag. Bei create: genannte andere Person (nur Hinweis). */
  member: TeamMemberLite | null;
  from: string;
  to: string;
  decision?: "genehmigt" | "abgelehnt";
  problems: string[];
};

export function absenceKindOf(text: string): AbsenceKind | null {
  if (/krank/i.test(text)) return "krank";
  if (/urlaub/i.test(text)) return "urlaub";
  if (/(abwesen|frei|sonderurlaub|arzt|beerdigung|umzug)/i.test(text)) return "sonstiges";
  return null;
}

/** Entscheidungs-Absicht eines Admins über einen Abwesenheits-Antrag? */
export function looksLikeAbsenceDecision(text: string): boolean {
  return (
    /(genehmig|ablehn|abgelehnt|lehn|freigeb|freigabe)/i.test(text) &&
    /(urlaub|abwesen|antrag|krank)/i.test(text)
  );
}

/** Beantragungs-Absicht (für die eigene Person)? */
export function looksLikeAbsence(text: string): boolean {
  if (looksLikeAbsenceDecision(text)) return false;
  return (
    /(beantrag|melde mich|ich bin|ich habe|ich nehme|ich brauche)/i.test(text) &&
    /(urlaub|krank|frei|abwesen|sonderurlaub)/i.test(text)
  ) || /(urlaub|krankmeldung)/i.test(text) && /(beantrag|vom|am|morgen|heute)/i.test(text);
}

export function parseAbsenceText(raw: string, members: TeamMemberLite[]): ParsedAbsence {
  const problems: string[] = [];
  const kind = absenceKindOf(raw);
  if (looksLikeAbsenceDecision(raw)) {
    const member = findMember(raw, members);
    if (!member) problems.push("Wessen Antrag? Bitte den Vornamen nennen (z. B. „Genehmige Annas Urlaub“).");
    const range = extractDateRange(raw);
    return {
      mode: "decide",
      kind,
      member,
      from: range?.from || "",
      to: range?.to || "",
      decision: /ablehn|abgelehnt|lehn/i.test(raw) ? "abgelehnt" : "genehmigt",
      problems,
    };
  }

  if (!kind) problems.push("Welche Art? Urlaub, krank oder sonstiges — z. B. „Beantrage Urlaub …“.");
  const range = extractDateRange(raw);
  let from = "";
  let to = "";
  if (range) {
    from = range.from;
    to = range.to;
  } else {
    const single = extractTaskDate(raw);
    from = single.date;
    to = single.date;
    // „morgen krank" ohne explizites Datum ist über extractTaskDate abgedeckt;
    // ganz ohne Datumsangabe bleibt heute als ehrlicher Vorschlag stehen.
  }
  const member = findMember(raw, members);
  return { mode: "create", kind, member, from, to, problems };
}

/* ── 9.2 Tausch: eigene Schicht anbieten / fremde übernehmen ────────────
   • „Biete meine Schicht am Freitag zum Tausch an"
   • „Ich übernehme Annas Schicht am Freitag"
   Das Anbieten läuft auf den eigenen Einsatz, das Übernehmen auf ein
   offenes Angebot — die Freigabe macht in beiden Fällen der Admin. */

export type ParsedSwap = {
  mode: "offer" | "accept";
  /** YYYY-MM-DD — Tag des Einsatzes. */
  date: string;
  /** Bei accept: von wem der Einsatz ist. */
  member: TeamMemberLite | null;
  problems: string[];
};

export function looksLikeSwap(text: string): boolean {
  if (/tausch/i.test(text)) return true;
  return /(übernehm|uebernehm)/i.test(text) && /(schicht|einsatz|dienst)/i.test(text);
}

export function parseSwapText(raw: string, members: TeamMemberLite[]): ParsedSwap {
  const problems: string[] = [];
  const { date } = extractTaskDate(raw);
  const wantsTake = /(übernehm|uebernehm|nehme ich|ich nehme|tausche mit|tausch mit)/i.test(raw);
  const member = findMember(raw, members);
  if (wantsTake && member) {
    return { mode: "accept", date, member, problems };
  }
  if (wantsTake && !member) {
    problems.push("Von wem willst du übernehmen? Bitte den Vornamen nennen (z. B. „Ich übernehme Annas Schicht am Freitag“).");
    return { mode: "accept", date, member, problems };
  }
  return { mode: "offer", date, member: null, problems };
}

/* ── 9.3 Verfügbarkeit (wöchentlich, eigene Person) ─────────────────────
   • „Ich kann samstags nicht"
   • „Samstags kann ich nur bis 12"
   • „Ich kann freitags von 8 bis 14"
   Verfügbarkeiten trägt jede Person für sich selbst ein — der Endpunkt
   kennt nur das eigene Konto. */

export type ParsedAvailability = {
  /** 0 = Montag … 6 = Sonntag */
  weekday: number | null;
  mode: "off" | "window";
  from: string; // "HH:MM" — bei „nur bis" ehrlich 00:00 (Tagesanfang)
  to: string;
  /** Genannte andere Person — Verfügbarkeit geht nur für einen selbst. */
  member: TeamMemberLite | null;
  problems: string[];
};

export function looksLikeAvailability(text: string): boolean {
  if (!/(ich kann|kann ich|verfügbar|verfuegbar|ich arbeite)/i.test(text)) return false;
  return extractWeekdays(text).length > 0 || /(montags|dienstags|mittwochs|donnerstags|freitags|samstags|sonnabends|sonntags)/i.test(text);
}

/* ── Stufe 3 (Masterprompt Kapitel 9.4–9.6): Zeit-Freigaben,
   Automationen, Festag-Entscheidungen. Wie überall: Nur die
   Absichtserkennung lebt hier — die Vorschau löst die echten Daten
   auf, gespeichert wird erst nach Bestätigung. ─────────────────────── */

/* ── 9.4 Zeit-Freigabe (Admin): Zeiten eines Mitarbeiters für einen
   Zeitraum freigeben oder mit Kommentar zurückschicken.
   • „Gib die Zeiten von Anna für letzte Woche frei"
   • „Zeiten von Anna freigeben"
   • „Schick Annas Zeiten für diese Woche zurück: Startzeit war falsch" */

export type ParsedTimeApproval = {
  member: TeamMemberLite | null;
  decision: "freigegeben" | "zurueck";
  /** Zeitraum als Datumsbereich; null = alle offenen Zeiten. */
  from: string | null;
  to: string | null;
  periodLabel: string;
  comment?: string;
  problems: string[];
};

export function looksLikeTimeApproval(text: string): boolean {
  if (!/(zeiten|stunden|schichten)/i.test(text)) return false;
  return /(freigeb|freigabe|genehmig|zurückschick|zurueckschick|schick.*zurück|schick.*zurueck|(gib|gebt|geben|gebe)\b[^.!?]*\bfrei\b)/i.test(
    text,
  );
}

/** Montag (YYYY-MM-DD) der Woche, in der `d` liegt. */
function mondayStr(d: Date): string {
  const out = new Date(d);
  out.setHours(0, 0, 0, 0);
  out.setDate(out.getDate() - ((out.getDay() + 6) % 7));
  return ymd(out);
}

function approvalPeriod(text: string): { from: string | null; to: string | null; label: string } {
  const lower = text.toLowerCase();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (/(letzte woche|letzter woche|vorige woche|voriger woche|letzten woche)/.test(lower)) {
    const thisMonday = new Date(`${mondayStr(today)}T12:00:00`);
    const lastMonday = new Date(thisMonday);
    lastMonday.setDate(lastMonday.getDate() - 7);
    const lastSunday = new Date(thisMonday);
    lastSunday.setDate(lastSunday.getDate() - 1);
    return { from: ymd(lastMonday), to: ymd(lastSunday), label: "letzte Woche" };
  }
  if (/(diese woche|dieser woche|diesen monat|diesem monat|diesen monat)/.test(lower) && /monat/.test(lower)) {
    const first = new Date(today.getFullYear(), today.getMonth(), 1);
    return { from: ymd(first), to: ymd(today), label: "diesen Monat" };
  }
  if (/(diese woche|dieser woche|diese woche)/.test(lower)) {
    const sunday = new Date(`${mondayStr(today)}T12:00:00`);
    sunday.setDate(sunday.getDate() + 6);
    return { from: mondayStr(today), to: ymd(sunday), label: "diese Woche" };
  }
  if (/letzten monat|letzter monat|vorigen monat/.test(lower)) {
    const first = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const last = new Date(today.getFullYear(), today.getMonth(), 0);
    return { from: ymd(first), to: ymd(last), label: "letzten Monat" };
  }
  if (/\bheute\b/.test(lower)) {
    return { from: ymd(today), to: ymd(today), label: "heute" };
  }
  const range = extractDateRange(text);
  if (range) return { from: range.from, to: range.to, label: "den genannten Zeitraum" };
  return { from: null, to: null, label: "alle offenen Zeiten" };
}

export function parseTimeApprovalText(raw: string, members: TeamMemberLite[]): ParsedTimeApproval {
  const problems: string[] = [];
  const decision: "freigegeben" | "zurueck" =
    /(zurückschick|zurueckschick|schick.*zurück|schick.*zurueck|ablehn)/i.test(raw) ? "zurueck" : "freigegeben";
  const member = findMember(raw, members);
  if (!member) problems.push("Wessen Zeiten? Bitte den Vornamen nennen (z. B. „Gib die Zeiten von Anna für letzte Woche frei“).");
  // Kommentar steht nach einem Doppelpunkt: „… zurück: Startzeit prüfen".
  let comment: string | undefined;
  const colon = raw.indexOf(":");
  if (colon >= 0) {
    const tail = raw.slice(colon + 1).trim();
    if (tail) comment = tail.charAt(0).toUpperCase() + tail.slice(1);
  }
  if (decision === "zurueck" && !comment) {
    problems.push("Beim Zurückschicken bitte einen kurzen Kommentar anhängen — z. B. „… zurück: Startzeit war falsch“.");
  }
  const period = approvalPeriod(raw);
  return { member, decision, from: period.from, to: period.to, periodLabel: period.label, comment, problems };
}

/* ── 9.5 Automationen per Satz ein-/ausschalten (Admin).
   • „Schalte die Freitags-Berichte aus"
   • „Aktiviere die Schicht-Erinnerungen"
   • „Rechnungs-Erinnerungen einschalten" */

import type { AutomationSettings } from "./types";

export type ParsedAutomation = {
  key: keyof AutomationSettings | null;
  label: string;
  enabled: boolean;
  problems: string[];
};

const AUTOMATION_PATTERNS: { key: keyof AutomationSettings; label: string; re: RegExp }[] = [
  { key: "weeklyReport", label: "Freitags-Wochenberichte", re: /(freitags|wochenbericht)/i },
  { key: "shiftReminder", label: "Schicht-Erinnerungen", re: /(schicht-erinnerung|start-erinnerung|erinnerung.*start|nicht gestartet|nicht im einsatz)/i },
  { key: "invoiceReminder", label: "Rechnungs-Erinnerungen", re: /(rechnungs-erinnerung|rechnung.*erinnerung|erinnerung.*rechnung)/i },
];

export function looksLikeAutomationToggle(text: string): boolean {
  if (!/(schalte|schalt|aktiviere|aktivier|deaktiviere|deaktivier|stelle|stell)/i.test(text)) return false;
  return AUTOMATION_PATTERNS.some((p) => p.re.test(text));
}

export function parseAutomationText(raw: string): ParsedAutomation {
  const problems: string[] = [];
  const hit = AUTOMATION_PATTERNS.find((p) => p.re.test(raw));
  if (!hit) {
    problems.push("Welche Automation? Freitags-Wochenberichte, Schicht-Erinnerungen oder Rechnungs-Erinnerungen.");
    return { key: null, label: "", enabled: false, problems };
  }
  const enabled = !/(aus|deaktivier)/i.test(raw);
  return { key: hit.key, label: hit.label, enabled, problems };
}

/* ── 9.6 Festag-Entscheidungen: reine Anzeige-Frage (kein Mutieren).
   • „Welche Entscheidungen sind offen?"
   • „Zeig mir die offenen Entscheidungen aus Festag" */

export function looksLikeDecisions(text: string): boolean {
  return /entscheidung/i.test(text) && /(offen|welche|zeig|gibt|stehen an|festag)/i.test(text);
}

export function parseAvailabilityText(raw: string, members: TeamMemberLite[]): ParsedAvailability {
  const problems: string[] = [];
  const weekdays = extractWeekdays(raw);
  const weekday = weekdays.length === 1 ? weekdays[0] : null;
  if (weekdays.length === 0) problems.push("Welcher Wochentag? Z. B. „samstags“.");
  if (weekdays.length > 1) problems.push("Bitte einen Tag pro Eingabe — z. B. „Ich kann samstags nicht“ und danach „… sonntags nicht“.");

  const member = findMember(raw, members);
  const isOff = /(nicht|keine zeit|geht nicht|kann nicht)/i.test(raw) && !/(bis|von)/i.test(raw);
  if (isOff) {
    return { weekday, mode: "off", from: "", to: "", member, problems };
  }
  // Zeitfenster: „von 8 bis 14" oder „nur bis 12"
  let from = "";
  let to = "";
  const range = /(?:von\s+)?(\d{1,2}(?:[:.]\d{2})?)\s*(?:bis|–|-)\s*(\d{1,2}(?:[:.]\d{2})?)\s*(?:uhr)?/i.exec(raw);
  if (range) {
    from = parseTimeToken(range[1]) || "";
    to = parseTimeToken(range[2]) || "";
  } else {
    const onlyTo = /nur bis\s+(\d{1,2}(?:[:.]\d{2})?)/i.exec(raw);
    if (onlyTo) {
      from = "00:00";
      to = parseTimeToken(onlyTo[1]) || "";
    }
  }
  if (!from || !to) {
    problems.push("Kein Zeitfenster erkannt — z. B. „von 8 bis 14“ oder „nur bis 12“. Oder meinst du gar nicht? Dann: „Ich kann samstags nicht“.");
  }
  return { weekday, mode: "window", from, to, member, problems };
}
