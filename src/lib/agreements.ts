/**
 * Verträge online unterschreiben (Stefan, 16.12.2026). Eine Seite schickt, die
 * andere liest, unterschreibt mit dem Finger oder schlägt eine Änderung vor,
 * und zwar in beide Richtungen. Jede Änderung ist eine neue Fassung: alte
 * Unterschriften gelten dann nicht mehr, weil jede an ihre Prüfsumme gebunden ist.
 *
 * Die Unterschriften liegen je Fassung und Seite in eigenen Dateien, damit zwei
 * Menschen im selben Moment unterschreiben können, ohne sich zu überschreiben.
 */
import { recordDigest } from "./protocol";
import { deleteJson, getJson, listJson, putJson } from "./store";
import { TEMPLATES } from "./templates";

export type AgreementSide = "company" | "person";
export type AgreementStatus = "open" | "signed" | "declined" | "withdrawn";
export type AgreementSign = { side: AgreementSide; email: string; name: string; at: string; version: number; digest: string; image: string };
export type AgreementStep = { at: string; email: string; name: string; what: "sent" | "changed" | "signed" | "declined" | "withdrawn"; version: number; note?: string };

export type Agreement = {
  id: string;
  companyId: string;
  companyName: string;
  title: string;
  text: string;
  /** Name der Vorlage, aus der es entstand. */
  templateId?: string;
  company: { email: string; name: string };
  person: { email: string; name: string; role: "worker" | "client" };
  version: number;
  /** Wer zuletzt geschickt hat; die andere Seite ist dran. */
  from: AgreementSide;
  status: AgreementStatus;
  steps: AgreementStep[];
  /** Fassung davor, damit man sieht, was sich geändert hat. */
  before?: string;
  /** Objekt, zu dem der Vertrag gehört: dort steht er unter „Dokumente". */
  siteName?: string;
  /** Eingescannter oder gewählter Vertrag (PDF, Ablage in lib/chat-files); der Text ist dann nur ein Satz dazu. */
  file?: { id: string; name: string; sha: string };
  /** Beim Scan von Hand angegeben: befristet, also nur auf Papier. */
  limited?: boolean;
  /** Bedingungen eines Papier-Arbeitsvertrags (J2): gelten für den Lohn, sobald die Leitung ihn als unterschrieben vermerkt. */
  terms?: { hourlyRate: number; kind: string; hoursPerWeek?: number; startDate?: string };
  createdAt: string;
  updatedAt: string;
};
export type AgreementView = Agreement & { signs: AgreementSign[]; mine: AgreementSide; paper?: string; gaps?: boolean; blanks?: string[] };

const root = (companyId: string) => `tmax/agreements/${companyId}/`;
const path = (companyId: string, id: string) => `${root(companyId)}${id}.json`;
const signRoot = (id: string, version: number) => `tmax/agreement-signs/${id}/${version}/`;

// `file` fehlt bei reinen Textverträgen: deren Prüfsumme bleibt, wie sie war.
export const digestOf = (a: Pick<Agreement, "id" | "title" | "text" | "version" | "file">) => recordDigest({ id: a.id, title: a.title, text: a.text, version: a.version, file: a.file?.sha });

/** Die gedruckten Unterschriftslinien am Ende braucht es online nicht. */
export function withoutSignLines(text: string): string {
  const i = text.search(/\n\s*_{12,}\s*\n\s*Ort, Datum/);
  return (i > 0 ? text.slice(0, i) : text).trim();
}

/** Lücken der Vorlage: solange welche offen sind, unterschreibt niemand. */
export const hasGaps = (text: string) => /_{4,}/.test(text);

/** Wörter rund um jeden Platzhalter der Vorlagen, je Zeile. */
const AROUND = TEMPLATES.flatMap((t) => withoutSignLines(t.body).split("\n").flatMap((line) => {
  const part = line.split(/\{\{\s*([a-z_]+)\s*\}\}/);
  return part.flatMap((key, i) => (i % 2 ? [{ left: part[i - 1], right: part[i + 1], label: t.fields.find((f) => f.key === key)?.label || "" }] : []));
}));

/** Was in jede Lücke gehört, in Reihenfolge; "" = unbekannt. Feste Regeln, kein Modell. */
export function blanksOf(text: string): string[] {
  return text.split("\n").flatMap((line) => {
    const part = line.split(/_{4,}/);
    return part.slice(1).map((right, i) => {
      const left = part[i];
      let best = { score: 3, label: "" };
      for (const c of AROUND) {
        let l = 0;
        while (l < c.left.length && l < left.length && c.left[c.left.length - 1 - l] === left[left.length - 1 - l]) l++;
        let r = 0;
        while (r < c.right.length && r < right.length && c.right[r] === right[r]) r++;
        if (l + r > best.score) best = { score: l + r, label: c.label };
      }
      return best.label;
    });
  });
}

/**
 * Wofür das Gesetz Papier verlangt. Ein befristeter Arbeitsvertrag ohne
 * Unterschrift auf Papier gilt als unbefristet (§ 14 Abs. 4, § 16 TzBfG),
 * Kündigung und Aufhebung sind online gar nicht wirksam (§ 623 BGB).
 */
export function paperNote(title: string, text: string, limited?: boolean): string | undefined {
  if (limited || /\bbefristet|befristung/i.test(title)) return "Ein befristeter Vertrag braucht die Unterschrift auf Papier (§ 14 Abs. 4 TzBfG). Druck ihn aus und unterschreibt von Hand.";
  if (/aufhebungsvertrag|auflösungsvertrag|\bkündigungsschreiben\b|^kündigung\b/i.test(title)) return "Kündigung und Aufhebung eines Arbeitsvertrags gelten nur mit Unterschrift auf Papier. Lade das PDF und unterschreibt es von Hand.";
  if (/arbeits|minijob|teilzeit|vollzeit|mitarbeit/i.test(`${title} ${text.slice(0, 600)}`) && /(^|[^n])befristet|befristung/i.test(text.replace(/unbefristet\w*/gi, ""))) return "Ein befristeter Arbeitsvertrag gilt nur mit Unterschrift auf Papier als befristet. Online unterschrieben läuft er ohne Ende weiter.";
  return undefined;
}

export async function readAgreement(companyId: string, id: string): Promise<Agreement | null> {
  return /^[a-f0-9-]{36}$/.test(id) ? getJson<Agreement>(path(companyId, id)) : null;
}
export const listAgreements = (companyId: string) => listJson<Agreement>(root(companyId));
export const saveAgreement = (a: Agreement) => putJson(path(a.companyId, a.id), a);
export const dropAgreement = (a: Agreement) => deleteJson(path(a.companyId, a.id));

export async function signsOf(a: Agreement): Promise<AgreementSign[]> {
  const digest = digestOf(a);
  return (await listJson<AgreementSign>(signRoot(a.id, a.version))).filter((s) => s.digest === digest).sort((x, y) => x.at.localeCompare(y.at));
}
export const addSign = (a: Agreement, s: AgreementSign) => putJson(`${signRoot(a.id, a.version)}${s.side}.json`, s);
