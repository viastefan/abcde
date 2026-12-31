/**
 * Leute im Marktplatz aus Sicht eines Betriebs (Stefan, 16.12.2026). Zwei Seiten, sauber getrennt:
 * Betriebe sehen Leute und ihre eigenen Aufträge, Selbstständige sehen Aufträge.
 * Gezeigt wird nur, wer das im Profil ausdrücklich erlaubt, freigeschaltet ist und in der Nähe
 * arbeitet: Vorname mit Anfangsbuchstabe, Ort, Arbeiten, Sterne. Keine E-Mail, kein Nachname, kein Foto.
 */
import { createHmac } from "crypto";
import { distanceMeters } from "./geo";
import { matchPerson, overlaps, type GigKind, type Pay, type PersonPublic } from "./market-data";
import { getPass, passOk } from "./market-pass";
import { cardOf, doneOf, type Gig, type Person } from "./market";
import { sideOf } from "./demo-room";
import { listJson } from "./store";
import { findUser } from "./auth";
import type { ScheduleEntry } from "./types";

const low = (s: string) => s.trim().toLowerCase();
/** Kennung statt E-Mail: lässt sich nicht zurückrechnen. */
export const personKey = (email: string) => createHmac("sha256", process.env.AUTH_SECRET || "schifta").update(`market:${low(email)}`).digest("hex").slice(0, 24);

export type Need = { date: string; start: string; end: string; kind?: GigKind; pay?: Pay; material?: boolean };

// Anna und Tom sind in jedem Beispiel-Raum dabei, sonst sehen sich die Räume nie.
const EXTRAS = new Set(["demo-anna@beispiel.de", "demo-tom@beispiel.de"]);
const sameSide = (p: Person, side: string) => (side ? EXTRAS.has(low(p.email)) || (p.demo !== true && sideOf(p.demo) === side) : !p.demo);

export async function findPeople(o: { side: string; staff: Set<string>; at: { lat: number; lng: number }; gigs: Gig[]; need?: Need; limit?: number }): Promise<{ view: PersonPublic; person: Person }[]> {
  const near = (await listJson<Person>("tmax/market/people/"))
    .filter((p) => sameSide(p, o.side) && !o.staff.has(low(p.email)) && (o.side ? true : p.findable === true))
    .map((p) => ({ p, km: Math.max(1, Math.round(distanceMeters(p, o.at) / 1000)) }))
    .filter((x) => x.km <= x.p.radiusKm)
    .sort((a, b) => a.km - b.km)
    .slice(0, 60);
  const out = await Promise.all(
    near.map(async ({ p, km }) => {
      if (!o.side && !passOk(await getPass(p.email))) return null;
      const n = o.need;
      if (n) {
        const busy = o.gigs.some((g) => !g.cancelled && overlaps(g, n) && g.bookings.some((b) => b.status === "bestaetigt" && (low(b.email) === low(p.email) || b.team?.people.some((x) => low(x.email) === low(p.email)))));
        if (busy) return null;
        const plan = await listJson<ScheduleEntry>(`tmax/schedule/${encodeURIComponent(low(p.email))}/`);
        if (plan.some((e) => e.endTime && overlaps({ date: e.date, start: e.startTime, end: e.endTime }, n))) return null;
      }
      const c = cardOf(p, o.gigs);
      const kind = n?.kind || "unterhalt";
      const match = matchPerson(c, { kind, date: n?.date || "2026-01-01", start: n?.start || "08:00", end: n?.end || "10:00", pay: n?.pay || { type: "stunde", amount: 22 }, material: n?.material ?? true }, { km, reach: p.radiusKm, done: doneOf(low(p.email), kind, o.gigs) });
      const [first, ...rest] = p.name.trim().split(/\s+/);
      const face = (await findUser(p.email).catch(() => null))?.avatarUrl;
      const view: PersonPublic = {
        key: personKey(p.email), name: rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first, city: p.city, km, kinds: c.kinds, ...(c.about ? { about: c.about } : {}), ...(c.stars ? { stars: c.stars } : {}), ratings: c.ratings, jobs: c.jobs, score: match.score,
        ...(c.years !== undefined ? { years: c.years } : {}), ...(c.gear ? { gear: c.gear } : {}), ...(c.langs ? { langs: c.langs } : {}), ...(c.insured ? { insured: true } : {}), ...(c.rate ? { rate: c.rate } : {}), ...(face ? { avatarUrl: face } : {}),
      };
      return { view, person: p };
    }),
  );
  return out.filter((x): x is NonNullable<typeof x> => Boolean(x)).sort((a, b) => b.view.score - a.view.score || a.view.km - b.view.km).slice(0, o.limit || 40);
}
