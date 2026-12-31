/**
 * Nicht angetreten (Stefan, 31.12.2026, 10:48): was mit einem geplanten Einsatz passiert, den niemand startet.
 *
 *   ab Beginn      „wartet"    nichts Schlimmes, die Person bekommt nach 5 Minuten eine Erinnerung
 *   ab 20 Minuten  „fehlt"     ROT: ohne Absage nicht gekommen, die Leitung bekommt Bescheid und entscheidet
 *   Absage/krank   „angesagt"  GELB: mit Ansage, ausstehend oder genehmigt
 *   kommt später   „kommt"     bis zur genannten Zeit ruhig, danach wieder rot
 *
 * Die Leitung entscheidet: kommt später, Ersatz, entschuldigt (wird gelb) oder unentschuldigt (bleibt rot).
 * Von selbst passiert nie etwas mit Stunden oder Lohn: ohne Schicht gibt es keine Zeit, und das Urteil fällt ein Mensch.
 * Jede Entscheidung steht als Beleg unter `tmax/ausfall/<Firma>/<Einsatz>.json`, auch wenn der Einsatz selbst verschwindet.
 */
import { berlinDateStr, berlinWallMs } from "./planist";
import type { Absence, ScheduleEntry, Shift } from "./types";

/** Minuten nach Beginn, ab denen ein Einsatz ohne Start als „fehlt" gilt. Dieselbe Grenze wie in der stillen Wache. */
export const FEHLT_AB = 20;
/** Nach der genannten Zeit bei „kommt später" noch so viele Minuten Geduld. */
export const KULANZ = 10;
/** Wer erst nach Beginn eingesprungen ist, bekommt so viele Minuten für den Weg, bevor die Zeit läuft. */
export const WEG = 30;
/** Ab wann die Person da sein muss: der Beginn, bei einer späten Vertretung die Zusage plus Weg. */
export const dueMs = (e: Pick<ScheduleEntry, "date" | "startTime" | "coverAt">): number => {
  const from = berlinWallMs(e.date, e.startTime), said = e.coverAt ? new Date(e.coverAt).getTime() : NaN;
  return Number.isFinite(said) && said + WEG * 60_000 > from && berlinDateStr(new Date(said)) === e.date ? said + WEG * 60_000 : from;
};

export type AusfallArt = "ohne" | "absage" | "krank" | "abwesend" | "tausch";
export type AusfallState = "wartet" | "fehlt" | "kommt" | "angesagt";
export type AusfallDecision = "kommt" | "ersatz" | "entschuldigt" | "unentschuldigt";
export const DECISIONS: AusfallDecision[] = ["kommt", "ersatz", "entschuldigt", "unentschuldigt"];

export type AusfallRecord = {
  id: string;
  companyId: string;
  email: string;
  name: string;
  date: string;
  startTime: string;
  endTime?: string;
  site: string;
  art: AusfallArt;
  /** Nur bei Ansage: wie die Leitung entschieden hat. */
  status?: "offen" | "genehmigt" | "abgelehnt";
  saidAt?: string;
  note?: string;
  decision?: AusfallDecision;
  /** „kommt später": HH:MM. */
  comesAt?: string;
  /** Wer einspringt. */
  toName?: string;
  by?: string;
  byName?: string;
  at?: string;
};

export type AusfallItem = AusfallRecord & {
  state: AusfallState;
  /** Minuten seit Beginn (nie negativ). */
  lateMin: number;
  /** Der Einsatz steht noch im Plan der Person. */
  planned: boolean;
  /** Wartet auf die Leitung. */
  open: boolean;
  /** Womit die Leitung eine Ansage entscheidet. */
  ask?: { type: "request" | "absence"; id: string };
};

const low = (s?: string) => (s || "").trim().toLowerCase();
export const siteOf = (e: { label?: string; title: string }) => (e.label || e.title || "").trim();
export const ausfallPrefix = (companyId: string) => `tmax/ausfall/${companyId}/`;
export const ausfallPath = (companyId: string, entryId: string) => `${ausfallPrefix(companyId)}${entryId}.json`;

function span(e: Pick<ScheduleEntry, "date" | "startTime" | "endTime">): { from: number; to: number } {
  const from = berlinWallMs(e.date, e.startTime);
  if (!e.endTime) return { from, to: from + 4 * 3600_000 };
  const to = berlinWallMs(e.date, e.endTime);
  return { from, to: to > from ? to : to + 86_400_000 };
}

/** Angetreten ist, wer in der Zeit gearbeitet hat oder höchstens eine Stunde vor Beginn gestartet ist. */
export function started(e: Pick<ScheduleEntry, "date" | "startTime" | "endTime">, shifts: Pick<Shift, "startAt" | "endAt">[], now = Date.now()): boolean {
  const { from, to } = span(e);
  return shifts.some((s) => {
    const a = new Date(s.startAt).getTime();
    const b = s.endAt ? new Date(s.endAt).getTime() : now;
    return (a >= from - 3600_000 && a < to) || (a < from && b > from + 5 * 60_000);
  });
}

/** Was ist mit diesem Einsatz? null = nichts zu zeigen (kommt noch oder ist angetreten). */
export function ausfallOf(opts: {
  entry: ScheduleEntry;
  person: { email: string; name: string };
  companyId: string;
  shifts: Pick<Shift, "startAt" | "endAt">[];
  absences: Absence[];
  record?: AusfallRecord | null;
  now?: number;
}): AusfallItem | null {
  const { entry: e, person, shifts, record: r } = opts;
  const now = opts.now ?? Date.now();
  if (started(e, shifts, now)) return null;
  const from = dueMs(e);
  const lateMin = Math.max(0, Math.floor((now - from) / 60_000));
  const base = {
    id: e.id, companyId: opts.companyId, email: low(person.email), name: person.name, date: e.date, startTime: e.startTime, endTime: e.endTime,
    site: siteOf(e), planned: true, lateMin,
    ...(r ? { decision: r.decision, comesAt: r.comesAt, toName: r.toName, by: r.by, byName: r.byName, at: r.at, note: r.note } : {}),
  };
  // Erst zählt, was die Leitung entschieden hat.
  if (r?.decision === "entschuldigt") return { ...base, art: r.art, status: "genehmigt", saidAt: r.saidAt, state: "angesagt", open: false };
  if (r?.decision === "unentschuldigt") return { ...base, art: "ohne", state: "fehlt", open: false };
  // Dann, was die Person gesagt hat: Absage, krank, Urlaub, Tausch.
  const q = e.request;
  if (q?.kind === "absage" && q.status === "offen")
    return { ...base, art: "absage", status: "offen", saidAt: q.createdAt, note: q.note, state: "angesagt", open: true, ask: { type: "request", id: q.id } };
  const away = opts.absences.find((a) => low(a.userEmail) === low(person.email) && a.status !== "abgelehnt" && a.from <= e.date && a.to >= e.date);
  if (away) {
    const open = away.status !== "genehmigt";
    return { ...base, art: away.kind === "krank" ? "krank" : "abwesend", status: open ? "offen" : "genehmigt", saidAt: away.createdAt, note: away.note, state: "angesagt", open, ...(open ? { ask: { type: "absence" as const, id: away.id } } : {}) };
  }
  if (now < from) return null;
  if (r?.decision === "kommt" && r.comesAt) {
    let comes = berlinWallMs(e.date, r.comesAt);
    if (comes < from) comes += 86_400_000;
    if (now < comes + KULANZ * 60_000) return { ...base, art: "ohne", saidAt: r.saidAt, state: "kommt", open: false };
  }
  if (e.swapOffer) return { ...base, art: "tausch", status: "offen", saidAt: e.swapOffer.offeredAt, note: e.swapOffer.note, state: "angesagt", open: false };
  if (lateMin < FEHLT_AB && e.date === berlinDateStr(new Date(now))) return { ...base, art: "ohne", state: "wartet", open: false };
  return { ...base, art: "ohne", ...(q?.kind === "absage" && q.status === "abgelehnt" ? { status: "abgelehnt" as const, saidAt: q.createdAt } : {}), state: "fehlt", open: true };
}

/** Aus einem Beleg allein, wenn der Einsatz nicht mehr bei der Person steht (abgesagt oder jemand springt ein). */
export function fromRecord(r: AusfallRecord): AusfallItem {
  const said = r.art !== "ohne" || r.decision === "entschuldigt";
  return { ...r, state: said ? "angesagt" : "fehlt", status: said ? r.status || "genehmigt" : r.status, lateMin: 0, planned: false, open: false };
}

/** Erst was auf eine Entscheidung wartet, rot vor gelb, dann das Neueste. */
export function sortAusfall(list: AusfallItem[]): AusfallItem[] {
  const rank = (i: AusfallItem) => (i.open ? 0 : 4) + ({ fehlt: 0, angesagt: 1, kommt: 2, wartet: 3 }[i.state]);
  return [...list].sort((a, b) => rank(a) - rank(b) || `${b.date}${b.startTime}`.localeCompare(`${a.date}${a.startTime}`) || a.name.localeCompare(b.name));
}
