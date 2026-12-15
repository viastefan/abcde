/**
 * Marktplatz (Stefan, 15.12.2026): Betriebe stellen Aufträge ein, wer
 * selbstständig arbeitet, nimmt sie in der eigenen Region an, allein oder als
 * Team zu zweit bis viert. Hier stehen nur Formen und reine Rechnungen, die
 * Server und Oberfläche teilen. Speicher und Regeln: lib/market.ts.
 */
import type { ContractService } from "./types";

export type GigKind = ContractService;
export const GIG_KINDS: GigKind[] = ["unterhalt", "grund", "glas", "treppenhaus", "bau", "sonder"];
export const GIG_COLOR: Record<GigKind, string> = { unterhalt: "#2f7de1", grund: "#d9622b", glas: "#0e7f90", treppenhaus: "#8459d8", bau: "#986905", sonder: "#d4548f" };
export const RADII = [10, 25, 50, 100];
export const TEAM_MAX = 4;

export type Pay = { type: "stunde" | "fest"; amount: number };
export type Rating = { stars: number; text?: string; at: string };
export type BookingStatus = "angefragt" | "bestaetigt" | "abgelehnt" | "zurueck";
export type MarketMessage = { by: string; name: string; text: string; at: string };
export type PersonLite = { email: string; name: string; avatarUrl?: string };
/** Was die andere Seite über eine Person sieht, wenn sie sich meldet. */
export type PersonCard = PersonLite & { city: string; about?: string; kinds: GigKind[]; stars?: number; ratings: number; jobs: number; kept: number; since: string };

export type BookingView = { person: PersonCard; size: number; team?: { name: string; people: PersonLite[] }; status: BookingStatus; at: string; messages: MarketMessage[]; forWorker?: Rating; forLead?: Rating };
export type GigView = {
  id: string; title: string; kind: GigKind; date: string; start: string; end: string; pay: Pay; spots: number; taken: number; mode: "sofort" | "auswahl";
  note?: string; material: boolean; zip: string; city: string; /** Auf etwa 1 km gerundet, bis die Zusage steht. */ lat: number; lng: number; km?: number;
  company: { name: string; stars?: number; ratings: number; jobs: number }; createdAt: string; state: "offen" | "voll" | "vorbei" | "abgesagt";
  /** Nur nach der Zusage oder für den Betrieb selbst. */
  address?: string; site?: string; contact?: string;
  mine?: BookingView; /** Nur für den Betrieb. */ bookings?: BookingView[];
};
export type TeamView = { id: string; name: string; code: string; owner: string; people: PersonLite[] };
export type PersonView = PersonCard & { zip: string; lat: number; lng: number; radiusKm: number; active: boolean };
export type MarketData = { me: PersonView | null; here: { city: string; zip: string; lat: number; lng: number; radiusKm: number }; gigs: GigView[]; mine: GigView[]; posted: GigView[] | null; team: TeamView | null; myEmail: string; myName: string };

const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** Dauer in Minuten, auch über Mitternacht. */
export const gigMinutes = (g: { start: string; end: string }) => { const d = min(g.end) - min(g.start); return d > 0 ? d : d + 1440; };
/** Was eine Person für den Auftrag bekommt. */
export const gigPay = (g: { start: string; end: string; pay: Pay }) => (g.pay.type === "fest" ? g.pay.amount : Math.round((gigMinutes(g) / 60) * g.pay.amount * 100) / 100);
export const overlaps = (a: { date: string; start: string; end: string }, b: { date: string; start: string; end: string }) =>
  a.date === b.date && min(a.start) < min(b.start) + gigMinutes(b) && min(b.start) < min(a.start) + gigMinutes(a);
