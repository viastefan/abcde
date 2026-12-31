import { randomBytes, randomUUID } from "crypto";
import { marketSide, sideOf } from "./demo-room";
import { distanceMeters } from "./geo";
import { ALERTS, ALERT_MIN, GEAR, GIG_KINDS, LANGS, PASS_VERSION, POST_KEYS, RADII, SLOTS, TEAM_MAX, gigMinutes, matchGig, matchPerson, overlaps, profileComplete, type Alert, type Match, type Skills, type Wishes, type BookingStatus, type BookingView, type GigKind, type GigView, type MarketMessage, type Pay, type PersonCard, type PersonLite, type PersonView, type Rating, type TeamView } from "./market-data";
import { BOND, bondDays, MIN_RATE, noteStops, RESULT_MIN } from "./market-rules";
import { notifyUser } from "./notify";
import { berlinDateStr, berlinWallMs } from "./planist";
import { nearestPlace, searchPlaces } from "./places";
import { getJson, listJson, putJson, updateJson } from "./store";
import type { Company, ScheduleEntry, StoredUser } from "./types";

/**
 * Speicher und Regeln des Marktplatzes (Formen: lib/market-data.ts).
 * - Genaue Adresse, Objektname und Kontakt sieht nur, wer eine Zusage hat.
 * - Wer im Betrieb angestellt ist, sieht dessen Aufträge nicht (keine
 *   Scheinselbstständigkeit neben dem Arbeitsvertrag).
 * - Stundello nimmt kein Geld an; bezahlt wird direkt zwischen beiden Seiten.
 * - Demo-Aufträge und echte Aufträge sehen einander nie.
 */
export type Booking = PersonLite & { size: number; team?: { id: string; name: string; people: PersonLite[] }; status: BookingStatus; at: string; late?: boolean; /** Bestätigt beim Annehmen (DEAL_POINTS). */ agreed?: { v: number; at: string }; messages: MarketMessage[]; forWorker?: Rating; forLead?: Rating };
export type Gig = {
  id: string; companyId: string; companyName: string; demo?: boolean | string; postedBy: string; title: string; kind: GigKind; date: string; start: string; end: string; pay: Pay; spots: number;
  mode: "sofort" | "auswahl"; note?: string; material: boolean; zip: string; city: string; lat: number; lng: number; address?: string; site?: string; cancelled?: boolean; /** Von Stundello entfernt, mit Begründung (Art. 17 DSA). */ removed?: { at: string; reason: string }; /** Vom Betrieb direkt gefragt. */ invited?: string[]; /** Ersatz bei Ausfall (lib/autopilot.ts). */ cover?: { event: string; move: string }; createdAt: string; bookings: Booking[]; /** Vom Betrieb beim Einstellen bestätigt. */ agreed?: { v: number; at: string };
};
export type Person = PersonLite & { zip: string; city: string; lat: number; lng: number; radiusKm: number; kinds: GigKind[]; about?: string; active: boolean; findable?: boolean; demo?: boolean | string; createdAt: string; teamId?: string } & Skills & Wishes;
export type Team = { id: string; name: string; code: string; owner: string; people: PersonLite[]; createdAt: string };

const low = (s: string) => s.trim().toLowerCase();
const enc = (s: string) => encodeURIComponent(low(s));
const gigPath = (id: string) => `tmax/market/gigs/${id}.json`;
const personPath = (email: string) => `tmax/market/people/${enc(email)}.json`;
const teamPath = (id: string) => `tmax/market/teams/${id}.json`;
export const txt = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
export class MarketError extends Error { constructor(message: string, public status = 400) { super(message); } }

export const listGigs = async (side: string) => (await listJson<Gig>("tmax/market/gigs/")).filter((g) => sideOf(g.demo) === side);
export const getGig = (id: string) => (/^[\w-]{8,64}$/.test(id) ? getJson<Gig>(gigPath(id)) : Promise.resolve(null));
export const getPerson = (email: string) => getJson<Person>(personPath(email));
export const getTeam = (id?: string) => (id ? getJson<Team>(teamPath(id)) : Promise.resolve(null));

const endMs = (g: Gig) => berlinWallMs(g.date, g.start) + gigMinutes(g) * 60_000;
export const takenOf = (g: Gig) => g.bookings.filter((b) => b.status === "bestaetigt").reduce((a, b) => a + b.size, 0);
export const stateOf = (g: Gig): GigView["state"] => (g.cancelled ? "abgesagt" : endMs(g) < Date.now() ? "vorbei" : takenOf(g) >= g.spots ? "voll" : "offen");
const avg = (l: (Rating | undefined)[]) => { const s = l.filter((r): r is Rating => Boolean(r)); return s.length ? { stars: Math.round((s.reduce((a, r) => a + r.stars, 0) / s.length) * 10) / 10, ratings: s.length } : { ratings: 0 }; };
const inTeam = (b: Booking, email: string) => low(b.email) === email || Boolean(b.team?.people.some((p) => low(p.email) === email));

function card(p: Person | null, b: PersonLite, all: Gig[]): PersonCard {
  const email = low(b.email);
  const own = all.flatMap((g) => g.bookings.filter((x) => inTeam(x, email)).map((x) => ({ g, x })));
  const jobs = own.filter(({ g, x }) => x.status === "bestaetigt" && stateOf(g) === "vorbei").length;
  const broken = own.filter(({ x }) => x.late).length;
  return { email: b.email, name: p?.name || b.name, avatarUrl: p?.avatarUrl || b.avatarUrl, city: p?.city || "", about: p?.about, kinds: p?.kinds || [], ...avg(own.map(({ x }) => x.forWorker)), jobs, kept: jobs + broken > 2 ? Math.round((jobs / (jobs + broken)) * 100) : 100, since: p?.createdAt || "", ...skillsOf(p) };
}
const skillsOf = (p: Person | null): Skills => (p ? { ...(p.years !== undefined ? { years: p.years } : {}), ...(p.gear?.length ? { gear: p.gear } : {}), ...(p.langs?.length ? { langs: p.langs } : {}), ...(p.insured ? { insured: true } : {}), ...(p.showRate && p.minRate ? { rate: p.minRate } : {}) } : {});
const kmTo = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => Math.max(1, Math.round(distanceMeters(a, b) / 1000));
export const cardOf = (p: Person, all: Gig[]) => card(p, p, all);
/** Einsatztage einer Person für denselben Betrieb in 90 Tagen, dieser Auftrag eingerechnet (Scheinselbstständigkeit, lib/market-rules.ts). */
export const bondOf = (email: string, g: Gig, all: Gig[]) => bondDays(all.filter((x) => x.companyId === g.companyId && !x.cancelled && x.bookings.some((b) => b.status === "bestaetigt" && inTeam(b, low(email)))).map((x) => x.date), g.date);
const bondView = (emails: string[], g: Gig, all: Gig[]) => { const n = Math.max(...emails.map((e) => bondOf(e, g, all))); return n >= BOND.hint ? { bond: n } : {}; };
/** Schon geschaffte Aufträge derselben Art. */
export const doneOf = (email: string, kind: GigKind, all: Gig[]) => all.filter((g) => g.kind === kind && stateOf(g) === "vorbei" && g.bookings.some((b) => b.status === "bestaetigt" && inTeam(b, email))).length;

/** Passt der Auftrag zu mir? Eigene Zusagen und der Dienstplan zählen als „keine Zeit". */
export function matchFor(p: Person, g: Gig, all: Gig[], plan: ScheduleEntry[]): Match {
  const email = low(p.email);
  const busy = all.some((x) => x.id !== g.id && !x.cancelled && overlaps(x, g) && x.bookings.some((b) => b.status === "bestaetigt" && inTeam(b, email))) || plan.some((x) => x.endTime && overlaps({ date: x.date, start: x.startTime, end: x.endTime }, g));
  return matchGig(p, g, { km: kmTo(p, g), done: doneOf(email, g.kind, all), busy });
}

export function personView(p: Person, all: Gig[]): PersonView {
  return { ...card(p, p, all), zip: p.zip, lat: p.lat, lng: p.lng, radiusKm: p.radiusKm, active: p.active, findable: p.findable === true, ...(p.days?.length ? { days: p.days } : {}), ...(p.slots?.length ? { slots: p.slots } : {}), ...(p.minRate ? { minRate: p.minRate } : {}), showRate: p.showRate === true, alert: p.alert || "gut", complete: profileComplete(p) };
}

/** Ein Auftrag aus Sicht einer Person. `full` = der Betrieb selbst. */
export function gigView(g: Gig, email: string, all: Gig[], people: Map<string, Person>, opts: { full?: boolean; from?: { lat: number; lng: number } } = {}): GigView {
  const view = (b: Booking): BookingView => { const p = people.get(low(b.email)) || null, c = card(p, b, all); return { person: { ...c, ...(b.agreed ? { checked: true } : {}) }, ...(b.agreed && b.status === "bestaetigt" ? { deal: true } : {}), ...(opts.full ? { match: matchPerson(c, g, { km: p ? kmTo(p, g) : null, reach: p?.radiusKm || 25, done: doneOf(low(b.email), g.kind, all) }) } : {}), size: b.size, ...(b.team ? { team: { name: b.team.name, people: b.team.people } } : {}), ...(opts.full ? bondView((b.team?.people || [b]).map((p) => p.email), g, all) : {}), status: b.status, at: b.at, messages: b.messages, forWorker: b.forWorker, forLead: b.forLead }; };
  const mineB = opts.full ? undefined : [...g.bookings].reverse().find((b) => inTeam(b, email));
  const open = opts.full || mineB?.status === "bestaetigt";
  const round = (n: number) => Math.round(n * 100) / 100;
  const own = all.filter((x) => x.companyId === g.companyId);
  return {
    id: g.id, title: g.title, kind: g.kind, date: g.date, start: g.start, end: g.end, pay: g.pay, spots: g.spots, taken: takenOf(g), mode: g.mode, ...(g.note ? { note: g.note } : {}), material: g.material, zip: g.zip, city: g.city,
    lat: open ? g.lat : round(g.lat), lng: open ? g.lng : round(g.lng),
    ...(opts.from ? { km: Math.max(1, Math.round(distanceMeters(opts.from, g) / 1000)) } : {}),
    company: { name: g.companyName, ...avg(own.flatMap((x) => x.bookings.map((b) => b.forLead))), jobs: own.filter((x) => stateOf(x) === "vorbei" && takenOf(x) > 0).length },
    createdAt: g.createdAt, state: stateOf(g),
    ...(open ? { ...(g.address ? { address: g.address } : {}), ...(g.site ? { site: g.site } : {}), contact: g.postedBy } : {}),
    ...(!opts.full && g.invited?.includes(email) ? { asked: true } : {}),
    ...(!opts.full ? bondView([email], g, all) : {}),
    ...(mineB ? { mine: view(mineB) } : {}),
    ...(opts.full ? { bookings: g.bookings.filter((b) => b.status !== "zurueck").map(view) } : {}),
  };
}

/** Eigene Betriebe einer Person: deren Aufträge bleiben unsichtbar. */
export const employersIds = (u: StoredUser, own?: Company | null) => new Set([u.companyId, u.homeCompanyId, own?.id, ...(u.memberships || []).map((m) => m.companyId)].filter(Boolean) as string[]);

export function placeOf(v: unknown): { zip: string; city: string; lat: number; lng: number } | null {
  const r = (v || {}) as Record<string, unknown>;
  const q = txt(r.zip, 10) || txt(r.city, 60);
  if (!q) return null;
  const hits = searchPlaces(q, 12);
  const hit = hits.find((h) => h.zip === txt(r.zip, 10) && low(h.place) === low(txt(r.city, 60))) || hits.find((h) => low(h.place) === low(txt(r.city, 60))) || hits[0];
  return hit ? { zip: hit.zip, city: hit.place, lat: hit.lat, lng: hit.lng } : null;
}

/** Angetippte Profil-Angaben: was mitkommt, wird geprüft übernommen, der Rest bleibt. */
function wishesOf(raw: Record<string, unknown>, old: Person | null): Skills & Wishes {
  const pick = <T extends string>(key: string, allowed: readonly T[], was?: T[]) => (Array.isArray(raw[key]) ? allowed.filter((x) => (raw[key] as unknown[]).includes(x)) : was || []);
  const num = (key: string, max: number, was?: number) => { if (!(key in raw)) return was; const n = Number(String(raw[key] ?? "").replace(",", ".")); return raw[key] !== null && raw[key] !== "" && Number.isFinite(n) && n >= 0 ? Math.min(max, Math.round(n * 100) / 100) : undefined; };
  const gear = pick("gear", GEAR, old?.gear), langs = pick("langs", LANGS, old?.langs), slots = pick("slots", SLOTS, old?.slots);
  const days = Array.isArray(raw.days) ? [0, 1, 2, 3, 4, 5, 6].filter((d) => (raw.days as unknown[]).includes(d)) : old?.days || [];
  const years = num("years", 60, old?.years), ask = num("minRate", 500, old?.minRate), minRate = ask ? Math.max(MIN_RATE, ask) : undefined;
  // Der eigene Preis: nie unter dem Mindestpreis des Marktplatzes, gezeigt nur auf Wunsch (E17).
  const showRate = typeof raw.showRate === "boolean" ? raw.showRate : old?.showRate;
  const alert = ALERTS.includes(raw.alert as Alert) ? (raw.alert as Alert) : old?.alert;
  const insured = typeof raw.insured === "boolean" ? raw.insured : old?.insured;
  return { ...(gear.length ? { gear } : {}), ...(langs.length ? { langs } : {}), ...(slots.length ? { slots } : {}), ...(days.length ? { days } : {}), ...(years !== undefined ? { years: Math.round(years) } : {}), ...(minRate ? { minRate } : {}), ...(showRate ? { showRate: true } : {}), ...(insured ? { insured: true } : {}), ...(alert ? { alert } : {}) };
}

export async function savePerson(u: StoredUser, side: string, raw: Record<string, unknown>): Promise<Person> {
  const old = await getPerson(u.email);
  const place = raw.place ? placeOf(raw.place) : old;
  if (!place) throw new MarketError("Sag uns zuerst, wo du arbeitest.");
  if (!old && raw.business !== true) throw new MarketError("Bitte bestätige, dass du selbstständig arbeitest.");
  const next: Person = {
    email: low(u.email), name: u.name, ...(u.avatarUrl ? { avatarUrl: u.avatarUrl } : {}), zip: place.zip, city: place.city, lat: place.lat, lng: place.lng,
    radiusKm: RADII.includes(Number(raw.radiusKm)) ? Number(raw.radiusKm) : old?.radiusKm || 25,
    kinds: Array.isArray(raw.kinds) ? GIG_KINDS.filter((k) => (raw.kinds as unknown[]).includes(k)) : old?.kinds || [],
    ...("about" in raw ? (txt(raw.about, 300) ? { about: txt(raw.about, 300) } : {}) : old?.about ? { about: old.about } : {}),
    ...wishesOf(raw, old),
    active: typeof raw.active === "boolean" ? raw.active : old?.active ?? true, findable: typeof raw.findable === "boolean" ? raw.findable : old?.findable ?? false, ...(side ? { demo: side } : {}), createdAt: old?.createdAt || new Date().toISOString(), ...(old?.teamId ? { teamId: old.teamId } : {}),
  };
  await putJson(personPath(u.email), next);
  return next;
}

export async function postGig(company: Company, u: StoredUser, raw: Record<string, unknown>): Promise<Gig> {
  const ticked = Array.isArray(raw.agreed) ? (raw.agreed as unknown[]) : [];
  if (raw.agree !== true || !POST_KEYS.every((k) => ticked.includes(k))) throw new MarketError("Bitte bestätige zuerst alle Punkte zur Vergabe. Siehst du keine, aktualisiere die App.");
  const note = txt(raw.note, 600);
  if (note.length < RESULT_MIN) throw new MarketError("Beschreib kurz, was am Ende fertig sein soll.");
  if (noteStops(note) || noteStops(txt(raw.title, 80))) throw new MarketError("Hier geht alles nur auf Rechnung. Bitte ändere deinen Text.");
  const date = txt(raw.date, 10), start = txt(raw.start, 5), end = txt(raw.end, 5);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(end) || start === end) throw new MarketError("Datum, Beginn und Ende fehlen noch.");
  if (berlinWallMs(date, start) < Date.now()) throw new MarketError("Der Beginn liegt schon in der Vergangenheit.");
  if (date > berlinDateStr(new Date(Date.now() + 120 * 86_400_000))) throw new MarketError("Höchstens 120 Tage im Voraus.");
  const kind = GIG_KINDS.includes(raw.kind as GigKind) ? (raw.kind as GigKind) : null;
  if (!kind) throw new MarketError("Welche Art von Reinigung ist es?");
  const pay = (raw.pay || {}) as Record<string, unknown>;
  const amount = Math.round(Number(String(pay.amount ?? "").replace(",", ".")) * 100) / 100;
  const type = pay.type === "fest" ? "fest" : "stunde";
  const minutes = gigMinutes({ start, end });
  if (minutes > 720) throw new MarketError("Ein Auftrag dauert höchstens 12 Stunden.");
  // Unter dem Mindestlohn der Branche geht nichts raus, auch nicht als Festpreis.
  if (!Number.isFinite(amount) || amount <= 0 || amount > 20_000 || (type === "stunde" ? amount : amount / (minutes / 60)) < MIN_RATE) throw new MarketError(`Mindestens ${MIN_RATE} € je Stunde, weniger ist für Selbstständige nicht fair.`);
  const spots = Math.min(20, Math.max(1, Math.round(Number(raw.spots) || 1)));
  const s = (company.sites || []).find((x) => x.id === raw.siteId || (txt(raw.site, 80) && low(x.name) === low(txt(raw.site, 80))));
  const place = s ? null : placeOf(raw.place);
  if (!s && !place) throw new MarketError("Wo ist der Auftrag?");
  const gig: Gig = {
    id: randomUUID(), companyId: company.id, companyName: company.name, ...(company.demo ? { demo: marketSide(company.ownerEmail, true) } : {}), postedBy: low(u.email), title: txt(raw.title, 80) || "", kind, date, start, end, pay: { type, amount }, spots,
    mode: raw.mode === "sofort" ? "sofort" : "auswahl", note, material: raw.material !== false,
    zip: s?.zip || place?.zip || "", city: s?.city || place?.city || (s ? nearestPlace(s.lat, s.lng) : "") || (s ? (s.address || "").split(",").pop()?.replace(/\d+/g, "").trim() || "" : ""), lat: s?.lat ?? place!.lat, lng: s?.lng ?? place!.lng,
    ...(s ? { site: s.name, ...(s.address ? { address: s.address } : {}) } : txt(raw.address, 160) ? { address: txt(raw.address, 160) } : {}), createdAt: new Date().toISOString(), bookings: [], agreed: { v: PASS_VERSION, at: new Date().toISOString() },
  };
  await putJson(gigPath(gig.id), gig);
  return gig;
}

const worth = (p: Person, m: { score: number; parts: { key: string; note: string }[] }) => !m.parts.some((x) => x.key === "time" && x.note === "busy") && m.score >= ALERT_MIN[p.alert || "gut"];
const payText = (g: Gig) => (g.pay.type === "fest" ? `${g.pay.amount} €` : `${g.pay.amount} €/h`);

/** Allen in der Nähe Bescheid sagen, die diese Arbeit suchen und zu der sie passen. Wer schon belegt ist oder weniger Hinweise will, wird nicht gestört. */
export async function announce(gig: Gig, staff: Set<string>) {
  const [all, list] = await Promise.all([listGigs(sideOf(gig.demo)), listJson<Person>("tmax/market/people/")]);
  const people = list.filter((p) => p.active && sideOf(p.demo) === sideOf(gig.demo) && !staff.has(low(p.email)) && (!p.kinds.length || p.kinds.includes(gig.kind)) && distanceMeters(p, gig) <= p.radiusKm * 1000);
  for (const p of people.slice(0, 300)) {
    const plan = await listJson<ScheduleEntry>(`tmax/schedule/${enc(p.email)}/`).catch(() => [] as ScheduleEntry[]);
    const m = matchFor(p, gig, all, plan);
    if (!worth(p, m)) continue;
    await notifyUser({ userEmail: p.email, kind: "market.new", title: `Passt zu ${m.score} %: Auftrag in ${gig.city}`, body: `${gig.date.split("-").reverse().slice(0, 2).join(".")}., ${gig.start} bis ${gig.end}, ${payText(gig)}, ${Math.max(1, Math.round(distanceMeters(p, gig) / 1000))} km entfernt` }).catch(() => undefined);
  }
}

/** Gleich nach dem Anlegen oder Einschalten des Profils: was schon offen ist und passt, in einer einzigen Nachricht. */
export async function suggestNow(p: Person, employers: Set<string>): Promise<number> {
  const all = await listGigs(sideOf(p.demo));
  const plan = await listJson<ScheduleEntry>(`tmax/schedule/${enc(p.email)}/`).catch(() => [] as ScheduleEntry[]);
  const picks = all
    .filter((g) => stateOf(g) === "offen" && !employers.has(g.companyId) && !g.bookings.some((b) => inTeam(b, low(p.email))) && distanceMeters(p, g) <= p.radiusKm * 1000 && (!p.kinds.length || p.kinds.includes(g.kind)))
    .map((g) => ({ g, m: matchFor(p, g, all, plan) }))
    .filter((x) => worth(p, x.m))
    .sort((a, b) => b.m.score - a.m.score);
  if (!picks.length) return 0;
  const best = picks[0];
  await notifyUser({ userEmail: p.email, kind: "market.new", title: picks.length === 1 ? "Ein Auftrag passt zu dir" : `${picks.length} Aufträge passen zu dir`, body: `Am besten: ${best.g.city}, ${best.g.date.split("-").reverse().slice(0, 2).join(".")}., ${best.g.start} bis ${best.g.end}, ${payText(best.g)} (${best.m.score} %)` }).catch(() => undefined);
  return picks.length;
}

async function change(id: string, fn: (g: Gig) => Gig): Promise<Gig> {
  const saved = await updateJson<Gig>(gigPath(id), (g) => (g ? fn(structuredClone(g)) : undefined));
  if (!saved) throw new MarketError("Diesen Auftrag gibt es nicht mehr.", 404);
  return saved;
}

export async function takeGig(id: string, u: StoredUser, asTeam: boolean, side: string, employers: Set<string>): Promise<{ gig: Gig; booking: Booking }> {
  const me = await getPerson(u.email);
  if (!me) throw new MarketError("Leg zuerst dein Profil an, dann kannst du annehmen.", 409);
  const gig = await getGig(id);
  if (!gig || sideOf(gig.demo) !== side) throw new MarketError("Diesen Auftrag gibt es nicht mehr.", 404);
  if (employers.has(gig.companyId)) throw new MarketError("Das ist ein Auftrag deines eigenen Betriebs.", 403);
  const team = asTeam ? await getTeam(me.teamId) : null;
  if (asTeam && (!team || low(team.owner) !== low(u.email))) throw new MarketError("Für ein Team nimmt an, wer es gegründet hat.", 403);
  const people = team ? team.people : [{ email: low(u.email), name: u.name, ...(u.avatarUrl ? { avatarUrl: u.avatarUrl } : {}) }];
  // Niemand doppelt: andere Zusagen und der eigene Dienstplan.
  const all = await listGigs(side);
  for (const p of people) {
    const e = low(p.email);
    const who = people.length > 1 ? `${p.name.split(" ")[0]} hat` : "Du hast";
    if (all.some((g) => g.id !== gig.id && !g.cancelled && overlaps(g, gig) && g.bookings.some((b) => b.status === "bestaetigt" && inTeam(b, e)))) throw new MarketError(`${who} zu dieser Zeit schon einen Auftrag.`, 409);
    const plan = await listJson<ScheduleEntry>(`tmax/schedule/${enc(e)}/`);
    if (plan.some((x) => x.endTime && overlaps({ date: x.date, start: x.startTime, end: x.endTime }, gig))) throw new MarketError(`${who} zu dieser Zeit schon eine Schicht.`, 409);
  }
  const booking: Booking = { email: low(u.email), name: u.name, ...(u.avatarUrl ? { avatarUrl: u.avatarUrl } : {}), size: people.length, ...(team ? { team: { id: team.id, name: team.name, people } } : {}), status: gig.mode === "sofort" ? "bestaetigt" : "angefragt", at: new Date().toISOString(), agreed: { v: PASS_VERSION, at: new Date().toISOString() }, messages: [] };
  const saved = await change(id, (g) => {
    if (stateOf(g) === "abgesagt") throw new MarketError("Dieser Auftrag wurde abgesagt.", 409);
    if (stateOf(g) !== "offen") throw new MarketError("Da war jemand schneller, der Auftrag ist vergeben.", 409);
    if (people.some((p) => g.bookings.some((b) => (b.status === "angefragt" || b.status === "bestaetigt") && inTeam(b, low(p.email))))) throw new MarketError("Du bist bei diesem Auftrag schon dabei.", 409);
    if (takenOf(g) + booking.size > g.spots) throw new MarketError(g.spots - takenOf(g) === 1 ? "Es ist nur noch 1 Platz frei." : `Es sind nur noch ${g.spots - takenOf(g)} Plätze frei.`, 409);
    g.bookings.push(booking);
    return g;
  });
  return { gig: saved, booking };
}

const active = (g: Gig, email: string) => g.bookings.find((b) => low(b.email) === low(email) && (b.status === "angefragt" || b.status === "bestaetigt"));

export const leaveGig = (id: string, email: string) => change(id, (g) => {
  const b = active(g, email);
  if (!b) throw new MarketError("Du bist bei diesem Auftrag nicht dabei.", 404);
  if (berlinWallMs(g.date, g.start) < Date.now()) throw new MarketError("Der Auftrag hat schon begonnen. Schreib dem Betrieb bitte direkt.", 409);
  if (b.status === "bestaetigt" && berlinWallMs(g.date, g.start) - Date.now() < 86_400_000) b.late = true;
  b.status = "zurueck";
  return g;
});

export const decideGig = (id: string, email: string, yes: boolean) => change(id, (g) => {
  const b = g.bookings.find((x) => low(x.email) === low(email) && x.status === "angefragt");
  if (!b) throw new MarketError("Diese Anfrage gibt es nicht mehr.", 404);
  if (yes && takenOf(g) + b.size > g.spots) throw new MarketError("Dafür sind nicht mehr genug Plätze frei.", 409);
  b.status = yes ? "bestaetigt" : "abgelehnt";
  return g;
});

export const removeGig = (id: string, reason: string) => change(id, (g) => ({ ...g, cancelled: true, removed: { at: new Date().toISOString(), reason } }));
export const cancelGig = (id: string) => change(id, (g) => ({ ...g, cancelled: true }));

export const writeGig = (id: string, email: string, by: PersonLite, text: string) => change(id, (g) => {
  const b = [...g.bookings].reverse().find((x) => low(x.email) === low(email));
  if (!b || b.status === "abgelehnt" || b.status === "zurueck") throw new MarketError("Hier kannst du gerade nicht schreiben.", 409);
  b.messages = [...b.messages, { by: low(by.email), name: by.name, text, at: new Date().toISOString() }].slice(-100);
  return g;
});

export const rateGig = (id: string, email: string, side: "forWorker" | "forLead", stars: number, text: string) => change(id, (g) => {
  const b = g.bookings.find((x) => low(x.email) === low(email) && x.status === "bestaetigt");
  if (!b || stateOf(g) !== "vorbei") throw new MarketError("Bewerten geht nach dem Auftrag.", 409);
  if (b[side]) throw new MarketError("Du hast schon bewertet.", 409);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw new MarketError("Bitte 1 bis 5 Sterne.");
  b[side] = { stars, ...(text ? { text } : {}), at: new Date().toISOString() };
  return g;
});

/* ── Teams: zu zweit bis viert, ohne eigene Firma ─────────────────────── */
const lite = (p: Person): PersonLite => ({ email: p.email, name: p.name, ...(p.avatarUrl ? { avatarUrl: p.avatarUrl } : {}) });
const setTeam = (email: string, teamId?: string) => updateJson<Person>(personPath(email), (p) => { if (!p) return undefined; const { teamId: _, ...rest } = p; return teamId ? { ...rest, teamId } : rest; });
export const teamView = (t: Team): TeamView => ({ id: t.id, name: t.name, code: t.code, owner: t.owner, people: t.people });

export async function makeTeam(email: string, name: string): Promise<Team> {
  const me = await getPerson(email);
  if (!me) throw new MarketError("Leg zuerst dein Profil an.", 409);
  if (await getTeam(me.teamId)) throw new MarketError("Du bist schon in einem Team.", 409);
  if (!name) throw new MarketError("Wie heißt euer Team?");
  const team: Team = { id: randomUUID(), name, code: randomBytes(4).toString("hex").toUpperCase().slice(0, 6), owner: me.email, people: [lite(me)], createdAt: new Date().toISOString() };
  await putJson(teamPath(team.id), team);
  await setTeam(email, team.id);
  return team;
}
export async function joinTeam(email: string, code: string): Promise<Team> {
  const me = await getPerson(email);
  if (!me) throw new MarketError("Leg zuerst dein Profil an.", 409);
  if (await getTeam(me.teamId)) throw new MarketError("Du bist schon in einem Team.", 409);
  const hit = (await listJson<Team>("tmax/market/teams/")).find((t) => t.code === code.toUpperCase());
  if (!hit) throw new MarketError("Diesen Team-Code gibt es nicht.", 404);
  const saved = await updateJson<Team>(teamPath(hit.id), (t) => {
    if (!t) return undefined;
    if (t.people.length >= TEAM_MAX) throw new MarketError("Das Team ist schon voll, höchstens vier Leute.", 409);
    return { ...t, people: [...t.people.filter((p) => low(p.email) !== me.email), lite(me)] };
  });
  await setTeam(email, hit.id);
  return saved!;
}
export async function leaveTeam(email: string): Promise<void> {
  const me = await getPerson(email);
  const team = await getTeam(me?.teamId);
  await setTeam(email);
  if (!team) return;
  const owner = low(team.owner) === low(email);
  // Geht, wer es gegründet hat, löst sich das Team auf.
  if (owner) await Promise.all(team.people.map((p) => setTeam(p.email)));
  await updateJson<Team>(teamPath(team.id), (t) => (t ? { ...t, people: owner ? [] : t.people.filter((p) => low(p.email) !== low(email)), ...(owner ? { code: "" } : {}) } : undefined));
}


/** Leute direkt fragen: sie sehen den Auftrag ganz oben. Zugesagt ist damit noch nichts. */
export const inviteTo = (id: string, emails: string[]) => change(id, (g) => {
  if (stateOf(g) !== "offen") throw new MarketError("Dieser Auftrag ist nicht mehr offen.", 409);
  g.invited = [...new Set([...(g.invited || []), ...emails.map(low)])].slice(0, 20);
  return g;
});
export const linkCover = (id: string, cover: { event: string; move: string }) => change(id, (g) => ({ ...g, cover }));
