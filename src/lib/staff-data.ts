/**
 * Versicherung und Lohndaten (Stefan, 27.12.2026, 15:20: „Versicherungen … vom Admin aus. Bau das mal ein"): was eine Person
 * für die Lohnabrechnung einmal angibt und welche Versicherungen die Firma hat. Gleiche Quelle für Browser und Server.
 * Bewusst nicht gefragt: Konfession, Steuerklasse und Kinder. Das bekommt das Lohnbüro vom Finanzamt (ELStAM).
 */
import type { Country } from "./region";

export type HealthKind = "gesetzlich" | "familie" | "privat";
export type OtherJob = "nein" | "minijob" | "haupt";
export const HEALTH_KINDS: HealthKind[] = ["gesetzlich", "familie", "privat"];
export const OTHER_JOBS: OtherJob[] = ["nein", "minijob", "haupt"];

/** Was fehlen kann. Die Reihenfolge ist die im Formular. */
export type StaffField = "birth" | "address" | "healthName" | "social" | "origin" | "other" | "taxId" | "iban" | "idNote";
export const STAFF_FIELDS: Record<Country, StaffField[]> = {
  DE: ["birth", "address", "healthName", "social", "other", "taxId", "iban", "idNote"],
  AT: ["birth", "address", "social", "iban"],
  CH: ["birth", "address", "social", "iban"],
};

export const POLICY_KINDS = ["haftpflicht", "unfall", "schluessel", "fahrzeug", "rechtsschutz", "andere"] as const;
export type PolicyKind = (typeof POLICY_KINDS)[number];
export type Policy = { id: string; kind: PolicyKind; name: string; number?: string; until?: string; phone?: string; at: string; by: string; /** Für welches Ende schon erinnert wurde. */ warned?: string };

/** Wortlaut des Hinweises nach § 2a SchwarzArbG. Ändert er sich, zählt ID_NOTE_VERSION hoch und jede Person bestätigt neu. */
export const ID_NOTE_VERSION = 1;
export const ID_NOTE = "Ich wurde darauf hingewiesen, dass ich bei der Arbeit immer meinen Personalausweis, Pass, Passersatz oder Ausweisersatz dabeihaben und dem Zoll auf Verlangen zeigen muss (§ 2a SchwarzArbG).";

export type StaffForm = {
  birth: string; street: string; zip: string; city: string; healthKind: HealthKind; healthName: string;
  /** Sozialversicherungsnummer, in der Schweiz die AHV-Nummer. */ social: string;
  /** Noch keine Nummer: dann braucht die Sofortmeldung Geburtsname, -ort und -land. */ socialNone: boolean;
  birthName: string; birthPlace: string; birthCountry: string; other: OtherJob | ""; taxId: string; iban: string; idNote: boolean;
};
export type StaffPerson = { email: string; name: string; kind?: string; startDate?: string; missing: StaffField[]; at?: string; sofort?: { at: string; by: string } };
export type StaffData = {
  role: "lead" | "member"; country: Country; demo: boolean; companyName: string;
  /** Eigene Angaben; Nummern nur mit den letzten Stellen. Inhaber haben keine. */
  me: { form: StaffForm; missing: StaffField[]; at?: string; ends: { social?: string; taxId?: string; iban?: string }; idNoteAt?: string } | null;
  people?: StaffPerson[]; gone?: { email: string; name: string }[];
  firm?: { betriebsnummer: string; policies: Policy[] };
};

export const EMPTY_FORM: StaffForm = { birth: "", street: "", zip: "", city: "", healthKind: "gesetzlich", healthName: "", social: "", socialNone: false, birthName: "", birthPlace: "", birthCountry: "", other: "", taxId: "", iban: "", idNote: false };
export const tight = (s: string) => s.replace(/[\s.\-/]/g, "").toUpperCase();

/** IBAN mit Prüfsumme (ISO 13616, Mod 97). */
export function ibanOk(raw: string): boolean {
  const s = tight(raw);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  const len: Record<string, number> = { DE: 22, AT: 20, CH: 21, PL: 28 };
  if (len[s.slice(0, 2)] && s.length !== len[s.slice(0, 2)]) return false;
  let rest = 0;
  for (const c of s.slice(4) + s.slice(0, 4)) for (const d of /\d/.test(c) ? c : String(c.charCodeAt(0) - 55)) rest = (rest * 10 + Number(d)) % 97;
  return rest === 1;
}

/** Versicherungsnummer mit Prüfziffer: deutsche Rentenversicherung, österreichische Sozialversicherung, Schweizer AHV. */
export function socialOk(raw: string, country: Country): boolean {
  const s = tight(raw);
  if (country === "AT") {
    if (!/^[1-9]\d{9}$/.test(s)) return false;
    const w = [3, 7, 9, 0, 5, 8, 4, 2, 1, 6];
    return [...s].reduce((sum, d, i) => sum + Number(d) * w[i], 0) % 11 === Number(s[3]);
  }
  if (country === "CH") {
    if (!/^756\d{10}$/.test(s)) return false;
    const sum = [...s.slice(0, 12)].reduce((n, d, i) => n + Number(d) * (i % 2 ? 3 : 1), 0);
    return (10 - (sum % 10)) % 10 === Number(s[12]);
  }
  if (!/^\d{8}[A-Z]\d{3}$/.test(s)) return false;
  const digits = s.slice(0, 8) + String(s.charCodeAt(8) - 64).padStart(2, "0") + s.slice(9, 11);
  const w = [2, 1, 2, 5, 7, 1, 2, 1, 2, 1, 2, 1];
  const sum = [...digits].reduce((n, d, i) => { const p = Number(d) * w[i]; return n + Math.floor(p / 10) + (p % 10); }, 0);
  return sum % 10 === Number(s[11]);
}

export function staffMissing(f: StaffForm | null, country: Country): StaffField[] {
  const x = f || EMPTY_FORM;
  return STAFF_FIELDS[country].flatMap((k): StaffField[] => {
    if (k === "address") return x.street && x.zip && x.city ? [] : [k];
    if (k === "social") return x.social ? [] : x.socialNone ? (x.birthPlace && x.birthCountry ? [] : ["origin"]) : [k];
    return x[k as "birth" | "healthName" | "other" | "taxId" | "iban" | "idNote"] ? [] : [k];
  });
}
/** Tage bis zum Ende, negativ = abgelaufen. */
export const daysTo = (until: string, today: string) => Math.round((Date.parse(until) - Date.parse(today)) / 86_400_000);
