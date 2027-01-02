/**
 * Auszahlung geregelt (Stefan, 02.01.2027: „bezahlt, ausstehend usw. mit Farben, Admin bestätigt die Auszahlung, Anfrage bei
 * verspäteter Auszahlung").
 *
 * Stand je Monat und Person:
 *   offen       der Monat läuft noch oder es gibt nichts abzurechnen
 *   faellig     der Monat ist vorbei (oder der Lohn ist freigegeben) und noch nicht als ausgezahlt vermerkt
 *   ausgezahlt  die Leitung hat „Lohn gezahlt" vermerkt (lib/wages.markPaid); ob das Geld da ist, bestätigt die Person selbst (receipt)
 * „Verspätet" ist ein fälliger Lohn nach dem Zahltag. Der Zahltag ist der 15. des Folgemonats: so steht es im Rahmentarifvertrag der
 * Gebäudereinigung, ein Arbeitsvertrag kann einen früheren Tag nennen. Die App behauptet deshalb nur „spätestens", nie mehr.
 *
 * Die Anfrage ist eine kurze Nachricht der Person an die Leitung, sichtbar beim Lohn. Hier fließt kein Geld und es stehen keine
 * Bankdaten: nur Stand, Datum und wer es vermerkt hat. Nichts davon geht an ein Sprachmodell oder einen Konnektor.
 */
import { getJson, listJson, putJson, updateJson } from "./store";
import { berlinDay } from "./wage-terms";
import type { WageLine } from "./wages";

export const PAY_DUE_DAY = 15;

export type PayState = "ohne-vertrag" | "offen" | "faellig" | "ausgezahlt";

export type PayAsk = {
  month: string;
  email: string;
  name: string;
  text: string;
  at: string;
  /** Wie oft nachgefragt wurde (höchstens einmal am Tag). */
  count: number;
  answer?: { text: string; at: string; byName: string };
  /** Mit dem Vermerk „ausgezahlt" ist die Anfrage erledigt. */
  closedAt?: string;
};

export type PayView = {
  state: PayState;
  /** Spätester Zahltag, YYYY-MM-DD. */
  dueOn: string;
  late: boolean;
  daysLate?: number;
  paidAt?: string;
  method?: string;
  paidByName?: string;
  /** Hat die Person den Eingang bestätigt (true), gemeldet, dass er fehlt (false), oder noch nichts gesagt (undefined)? */
  received?: boolean;
  ask?: PayAsk;
};

/** Der 15. des Monats nach dem Lohnmonat. */
export function dueDay(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
  return `${ny}-${String(nm).padStart(2, "0")}-${String(PAY_DUE_DAY).padStart(2, "0")}`;
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

/** Reine Rechnung: Stand der Auszahlung aus der Lohnzeile und dem heutigen Tag. */
export function payView(line: Pick<WageLine, "status" | "month" | "amount" | "shifts" | "shiftsOpen" | "record">, today = berlinDay(), ask?: PayAsk | null): PayView {
  const dueOn = dueDay(line.month);
  const rec = line.record;
  if (line.status === "ausgezahlt" || rec?.paidAt) {
    return { state: "ausgezahlt", dueOn, late: false, paidAt: rec?.paidAt, method: rec?.method, paidByName: rec?.paidByName, ...(rec?.receipt ? { received: rec.receipt.ok } : {}), ...(ask ? { ask } : {}) };
  }
  if (line.status === "ohne-vertrag") return { state: "ohne-vertrag", dueOn, late: false };
  const over = line.month < today.slice(0, 7);
  const something = (line.amount ?? 0) > 0 || line.shifts > 0 || line.shiftsOpen > 0;
  if (!something || (!over && line.status !== "freigegeben")) return { state: "offen", dueOn, late: false, ...(ask ? { ask } : {}) };
  const late = today > dueOn;
  return { state: "faellig", dueOn, late, ...(late ? { daysLate: daysBetween(dueOn, today) } : {}), ...(ask ? { ask } : {}) };
}

const enc = (email: string) => encodeURIComponent(email.toLowerCase());
const askPath = (cid: string, month: string, email: string) => `tmax/wage-asks/${cid}/${month}/${enc(email)}.json`;

export const getAsk = (cid: string, month: string, email: string) => getJson<PayAsk>(askPath(cid, month, email));
export const listAsks = (cid: string, month: string) => listJson<PayAsk>(`tmax/wage-asks/${cid}/${month}/`);

export class PayAskError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

/** Die Person fragt nach. Höchstens einmal in 20 Stunden, solange niemand geantwortet hat. */
export async function putAsk(cid: string, who: { email: string; name: string }, month: string, raw: string, now = new Date()): Promise<PayAsk> {
  const text = raw.trim().replace(/\s+/g, " ").slice(0, 300);
  const at = now.toISOString();
  let tooSoon = false;
  const next = await updateJson<PayAsk>(askPath(cid, month, who.email), (cur) => {
    tooSoon = false;
    if (cur && !cur.closedAt && !cur.answer && now.getTime() - Date.parse(cur.at) < 20 * 3_600_000) { tooSoon = true; return undefined; }
    return { month, email: who.email.toLowerCase(), name: who.name, text, at, count: cur && !cur.closedAt ? cur.count + 1 : 1 };
  });
  if (tooSoon) throw new PayAskError("Du hast heute schon nachgefragt. Deine Leitung hat die Nachricht.", 409);
  if (!next) throw new PayAskError("Die Anfrage ließ sich nicht speichern. Bitte versuch es noch einmal.", 500);
  return next;
}

/** Die Leitung antwortet kurz, z. B. „Überweisung geht am Freitag raus". */
export async function answerAsk(cid: string, month: string, email: string, by: { name: string }, raw: string): Promise<PayAsk> {
  const text = raw.trim().replace(/\s+/g, " ").slice(0, 300);
  if (text.length < 2) throw new PayAskError("Schreib bitte einen kurzen Satz.");
  const at = new Date().toISOString();
  const next = await updateJson<PayAsk>(askPath(cid, month, email), (cur) => (cur ? { ...cur, answer: { text, at, byName: by.name } } : undefined));
  if (!next) throw new PayAskError("Diese Anfrage gibt es nicht mehr.", 404);
  return next;
}

/** Ausgezahlt vermerkt: die Anfrage ist erledigt, bleibt aber stehen. */
export async function closeAsk(cid: string, month: string, email: string): Promise<void> {
  const cur = await getAsk(cid, month, email).catch(() => null);
  if (cur && !cur.closedAt) await putJson(askPath(cid, month, email), { ...cur, closedAt: new Date().toISOString() });
}
