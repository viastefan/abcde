/**
 * Marktplatz (Stefan, 15.12.2026): Betriebe stellen Aufträge ein, wer
 * selbstständig arbeitet, nimmt sie in der eigenen Region an, allein oder als
 * Team zu zweit bis viert. Hier stehen nur Formen und reine Rechnungen, die
 * Server und Oberfläche teilen. Speicher und Regeln: lib/market.ts.
 */
import type { ContractService } from "./types";

export type GigKind = ContractService;
export const GIG_KINDS: GigKind[] = ["unterhalt", "grund", "glas", "treppenhaus", "bau", "sonder"];
export const GIG_COLOR: Record<GigKind, string> = { unterhalt: "#2887ed", grund: "#c93a5e", glas: "#3690ee", treppenhaus: "#8459d8", bau: "#3c93ef", sonder: "#e0703a" };
export const RADII = [10, 25, 50, 100];
export const TEAM_MAX = 4;

/** Profil (16.12.2026): zum Antippen, damit niemand viel schreiben muss. */
export const GEAR = ["auto", "sauger", "einscheibe", "leiter", "mittel"] as const;
export const SLOTS = ["frueh", "tag", "abend", "nacht"] as const;
export const LANGS = ["de", "en", "pl", "ru", "uk", "tr", "ro", "hr", "ar"] as const;
/** Hinweise auf passende Aufträge (Stefan, 17.12.2026, 19:37 Uhr): ab welcher Passgenauigkeit es klingelt. */
export const ALERTS = ["alle", "gut", "top"] as const;
export type Alert = (typeof ALERTS)[number];
export const ALERT_MIN: Record<Alert, number> = { alle: 0, gut: 60, top: 80 };
export type Gear = (typeof GEAR)[number];
export type Slot = (typeof SLOTS)[number];
export type Lang = (typeof LANGS)[number];
/** Was alle sehen, die eine Person beurteilen. Versichert ist die eigene Angabe, nicht geprüft. */
export type Skills = { years?: number; gear?: Gear[]; langs?: Lang[]; insured?: boolean; /** Eigener Preis je Stunde, nur wenn die Person ihn zeigt. */ rate?: number };
/** Was nur die Person selbst sieht und der Match-Score nutzt. Tage: 0 = Montag. */
export type Wishes = { days?: number[]; slots?: Slot[]; minRate?: number; /** Betriebe sehen diesen Preis, bevor sie anfragen (E17). */ showRate?: boolean; /** Wie viele Hinweise: alle, nur gute oder nur beste Treffer. */ alert?: Alert };

/** Ein Grund im Match-Score: Punkte von höchstens `max`, `note` ist der Textschlüssel mk.mt.<note>. */
export type MatchPart = { key: "work" | "near" | "time" | "pay" | "gear" | "stars" | "kept"; got: number; max: number; note: string; n?: number };
export type Match = { score: number; parts: MatchPart[] };

export type Pay = { type: "stunde" | "fest"; amount: number };
export type Rating = { stars: number; text?: string; at: string };
export type BookingStatus = "angefragt" | "bestaetigt" | "abgelehnt" | "zurueck";
export type MarketMessage = { by: string; name: string; text: string; at: string };
export type PersonLite = { email: string; name: string; avatarUrl?: string };
/** Was die andere Seite über eine Person sieht, wenn sie sich meldet. */
export type PersonCard = PersonLite & { /** Gewerbe, Steuerdaten und Haftpflicht sind hinterlegt. */ checked?: boolean; city: string; about?: string; kinds: GigKind[]; stars?: number; ratings: number; jobs: number; kept: number; since: string } & Skills;

/** Eine Person, wie Betriebe sie beim Suchen sehen: ohne E-Mail, Nachname und Foto (lib/market-people.ts). */
export type PersonPublic = { key: string; name: string; city: string; km: number; kinds: GigKind[]; about?: string; stars?: number; ratings: number; jobs: number; score: number; /** Profilbild, wenn die Person eines hat (Stefan, 30.12.2026, 14:13: Leute immer mit Bild). */ avatarUrl?: string } & Skills;

export type BookingView = { person: PersonCard; /** Nur für den Betrieb: wie gut die Person zum Auftrag passt. */ match?: Match; size: number; team?: { name: string; people: PersonLite[] }; status: BookingStatus; at: string; messages: MarketMessage[]; forWorker?: Rating; forLead?: Rating; /** Der Beleg zur Zusage ist da. */ deal?: boolean; /** Einsatztage für denselben Betrieb in 90 Tagen, erst ab dem Hinweis (lib/market-rules.ts). */ bond?: number };
export type GigView = {
  id: string; title: string; kind: GigKind; date: string; start: string; end: string; pay: Pay; spots: number; taken: number; mode: "sofort" | "auswahl";
  note?: string; material: boolean; zip: string; city: string; /** Auf etwa 1 km gerundet, bis die Zusage steht. */ lat: number; lng: number; km?: number; /** Wie gut der Auftrag zu mir passt, nur mit Profil. */ match?: Match;
  company: { name: string; stars?: number; ratings: number; jobs: number }; createdAt: string; state: "offen" | "voll" | "vorbei" | "abgesagt";
  /** Nur nach der Zusage oder für den Betrieb selbst. */
  address?: string; site?: string; contact?: string;
  /** Der Betrieb hat mich dafür gefragt. */ asked?: boolean; /** So oft wäre ich mit diesem Auftrag in 90 Tagen bei diesem Betrieb, erst ab dem Hinweis. */ bond?: number; /** Nur für den Betrieb: wen er gefragt hat (Kennungen). */ askedKeys?: string[];
  mine?: BookingView; /** Nur für den Betrieb. */ bookings?: BookingView[];
};
export type TeamView = { id: string; name: string; code: string; owner: string; people: PersonLite[] };
export type PersonView = PersonCard & { zip: string; lat: number; lng: number; radiusKm: number; active: boolean; /** Betriebe dürfen mich finden und fragen. */ findable: boolean; /** 0 bis 100: wie vollständig das Profil ist. */ complete: number } & Wishes;
/* ── Freischaltung (lib/market-pass.ts) ─────────────────────────────────── */
/** Fassung der Erklärungen. Ändert sich ein Text, hochzählen: dann bestätigt jeder neu. */
export const PASS_VERSION = 2;
export const PASS_COUNTRIES = ["DE", "AT", "CH"] as const;
export const PASS_FORMS = ["einzel", "gbr", "gmbh"] as const;
export type PassCountry = (typeof PASS_COUNTRIES)[number];
export type PassForm = (typeof PASS_FORMS)[number];
/** Was die Person einmal bestätigt. Der deutsche Wortlaut gilt und wird gespeichert, die App zeigt ihn übersetzt (mk.ps.p.<key>). */
export const PASS_POINTS = [
  { key: "gewerbe", text: "Ich arbeite selbstständig auf eigene Rechnung und mein Gewerbe ist angemeldet, wo nötig auch bei der Handwerkskammer." },
  { key: "frei", text: "Ich entscheide selbst, welche Aufträge ich annehme und wie ich sie ausführe. Ich arbeite nicht auf Dauer nur für einen einzigen Betrieb." },
  { key: "abgaben", text: "Um Steuern, Krankenversicherung und Vorsorge kümmere ich mich selbst." },
  { key: "haftung", text: "Ich bin betrieblich haftpflichtversichert und stehe für meine Arbeit ein." },
  { key: "team", text: "Wer mit mir kommt, ist selbst selbstständig oder bei mir angemeldet und bekommt mindestens den Mindestlohn. Das weise ich auf Verlangen nach." },
  { key: "schifta", text: "Stundello vermittelt nur. Der Vertrag entsteht zwischen dem Betrieb und mir. Meine Angaben stimmen, und Stundello darf sie speichern und melden, wo das Gesetz es verlangt." },
] as const;
/** Was bei jedem einzelnen Auftrag bestätigt und in den Beleg geschrieben wird. */
export const DEAL_POINTS = {
  person: ["Ich nehme diesen Auftrag als selbstständiges Unternehmen an, zu Zeit, Ort und Preis wie angegeben.", "Ich führe ihn eigenverantwortlich aus und stelle dem Betrieb selbst eine Rechnung.", "Kommen Leute mit, bin nur ich für sie verantwortlich. Ich verleihe niemanden an den Betrieb."],
  betrieb: ["Wir vergeben diesen Auftrag an ein selbstständiges Unternehmen, nicht an Angestellte.", "Wir geben nur das Ergebnis vor. Niemand kommt in unser Team, in unseren Dienstplan oder unter unsere Anweisung.", "Wir zahlen direkt auf Rechnung und wissen, dass wir für den Mindestlohn mitgebrachter Leute mithaften können."],
};
/** Der Betrieb hakt jeden Punkt einzeln ab (mk.po.a.<key>), in der Reihenfolge von DEAL_POINTS.betrieb. */
export const POST_KEYS = ["selbst", "ergebnis", "rechnung"] as const;
export type PassView = { ok: boolean; at?: string; name?: string; firm?: string; form?: PassForm; country?: PassCountry; birth?: string; street?: string; zip?: string; city?: string; insurer?: string; taxEnd?: string; idEnd?: string; vatId?: string; doc?: string };

export type MarketData = { /** Darf ich annehmen? Anschauen geht immer. */ pass: PassView; me: PersonView | null; here: { city: string; zip: string; lat: number; lng: number; radiusKm: number }; gigs: GigView[]; mine: GigView[]; posted: GigView[] | null; /** Nur für Betriebe: Leute in der Nähe. */ people: PersonPublic[] | null; team: TeamView | null; myEmail: string; myName: string };

const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Dauer in Minuten, auch über Mitternacht. */
export const gigMinutes = (g: { start: string; end: string }) => { const d = min(g.end) - min(g.start); return d > 0 ? d : d + 1440; };
/** Was eine Person für den Auftrag bekommt. */
export const gigPay = (g: { start: string; end: string; pay: Pay }) => (g.pay.type === "fest" ? g.pay.amount : Math.round((gigMinutes(g) / 60) * g.pay.amount * 100) / 100);
export const overlaps = (a: { date: string; start: string; end: string }, b: { date: string; start: string; end: string }) =>
  a.date === b.date && min(a.start) < min(b.start) + gigMinutes(b) && min(b.start) < min(a.start) + gigMinutes(a);

/* ── Match-Score ──────────────────────────────────────────────────────────
 * Reine Rechnung aus den Angaben beider Seiten, kein Sprachmodell. Jeder Punkt
 * hat einen Grund, den beide lesen können. Der Score sortiert nur, er sperrt
 * niemanden aus. Fehlt eine Angabe, zählt sie halb statt gar nicht.
 */
type GigFacts = { kind: GigKind; date: string; start: string; end: string; pay: Pay; material: boolean };
const sum = (parts: MatchPart[]): Match => ({ parts, score: Math.round((parts.reduce((a, p) => a + p.got, 0) / parts.reduce((a, p) => a + p.max, 0)) * 100) });
const weekday = (d: string) => (new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7;
export const slotOf = (start: string): Slot => { const h = Number(start.slice(0, 2)); return h >= 22 || h < 5 ? "nacht" : h < 10 ? "frueh" : h < 16 ? "tag" : "abend"; };
/** Stundensatz, auch beim Festpreis. */
export const hourly = (g: { start: string; end: string; pay: Pay }) => (g.pay.type === "stunde" ? g.pay.amount : g.pay.amount / (gigMinutes(g) / 60));

const workPart = (kinds: GigKind[], kind: GigKind, done: number, max: number): MatchPart =>
  done > 0 ? { key: "work", got: max, max, note: "done", n: done } : kinds.includes(kind) ? { key: "work", got: Math.round(max * 0.9), max, note: "work" } : kinds.length ? { key: "work", got: Math.round(max * 0.15), max, note: "workNo" } : { key: "work", got: Math.round(max * 0.5), max, note: "workOpen" };
const nearPart = (km: number, reach: number, max: number): MatchPart => ({ key: "near", got: Math.round(max * Math.max(0.1, 1 - 0.8 * Math.min(1, km / Math.max(1, reach)))), max, note: "near", n: km });
const gearPart = (material: boolean, gear: Gear[] | undefined, max: number): MatchPart => {
  if (material) return { key: "gear", got: max, max, note: "gearThere" };
  const own = (gear || []).filter((g) => g !== "auto").length;
  return own ? { key: "gear", got: max, max, note: "gearOwn" } : { key: "gear", got: Math.round(max * 0.2), max, note: "gearBring" };
};

/** Wie gut passt der Auftrag zu mir? */
export function matchGig(p: { kinds: GigKind[]; radiusKm: number } & Skills & Wishes, g: GigFacts, o: { km: number; done: number; busy: boolean }): Match {
  const day = !p.days?.length || p.days.includes(weekday(g.date)), slot = !p.slots?.length || p.slots.includes(slotOf(g.start));
  const told = Boolean(p.days?.length || p.slots?.length);
  const rate = hourly(g);
  return sum([
    workPart(p.kinds, g.kind, o.done, 30),
    nearPart(o.km, p.radiusKm, 25),
    o.busy ? { key: "time", got: 0, max: 20, note: "busy" } : !told ? { key: "time", got: 14, max: 20, note: "free" } : day && slot ? { key: "time", got: 20, max: 20, note: "timeFits" } : { key: "time", got: day || slot ? 8 : 2, max: 20, note: "timeOff" },
    !p.minRate ? { key: "pay", got: 10, max: 15, note: "pay", n: Math.round(rate) } : rate >= p.minRate ? { key: "pay", got: 15, max: 15, note: "payOver", n: Math.round(rate) } : { key: "pay", got: Math.max(0, Math.round(15 * (1 - ((p.minRate - rate) / p.minRate) * 3))), max: 15, note: "payUnder", n: Math.round(rate) },
    gearPart(g.material, p.gear, 10),
  ]);
}

/** Wie gut passt die Person zum Auftrag? Für den Betrieb. */
export function matchPerson(p: PersonCard, g: GigFacts, o: { km: number | null; reach: number; done: number }): Match {
  return sum([
    workPart(p.kinds, g.kind, o.done, 30),
    ...(o.km === null ? [] : [nearPart(o.km, o.reach, 20)]),
    p.ratings ? { key: "stars" as const, got: Math.round((p.stars! / 5) * 25), max: 25, note: "stars", n: p.stars } : { key: "stars" as const, got: 14, max: 25, note: "starsNew" },
    p.jobs ? { key: "kept" as const, got: Math.round(p.kept / 100 * 15), max: 15, note: "kept", n: p.kept } : { key: "kept" as const, got: 9, max: 15, note: "keptNew" },
    gearPart(g.material, p.gear, 10),
  ]);
}

export const profileComplete = (p: { kinds: GigKind[]; about?: string; avatarUrl?: string } & Skills & Wishes) =>
  Math.round(([p.avatarUrl, p.kinds.length, p.about, p.years !== undefined, p.gear?.length, p.langs?.length, p.days?.length, p.slots?.length, p.minRate].filter(Boolean).length + 1) * 10);
