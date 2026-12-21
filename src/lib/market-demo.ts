import { randomUUID } from "crypto";
import type { GigKind, Pay } from "./market-data";
import type { Booking, Gig, Person } from "./market";
import { demoAccounts, sideOf } from "./demo-room";
import { berlinDateStr } from "./planist";
import { listJson, putJson } from "./store";
import type { Company } from "./types";

/** Beispiel-Aufträge, nur für die Demo-Firma. Alles ausgedacht, alle Adressen sind beispiel.de. */
const day = (n: number) => berlinDateStr(new Date(Date.now() + n * 86_400_000));
const at = (n: number) => new Date(Date.now() - n * 3600_000).toISOString();

export async function ensureDemoMarket(own: Company | null, side: string): Promise<void> {
  const gigs = (await listJson<Gig>("tmax/market/gigs/")).filter((g) => sideOf(g.demo) === side);
  const s = own?.demo ? own.sites?.[0] : undefined;
  const hasMarket = gigs.some((g) => g.companyId.startsWith("demo-markt") && g.date > day(0));
  const hasOwn = !s || gigs.some((g) => g.companyId === own!.id && g.date > day(0));
  if (hasMarket && hasOwn) return;
  const row = (c: string, kind: GigKind, d: number, start: string, end: string, pay: Pay, spots: number, mode: Gig["mode"], city: string, zip: string, lat: number, lng: number, note: string, h: number, bookings: Booking[] = []): Gig => ({
    id: randomUUID(), companyId: `demo-markt-${c.split(" ")[0].toLowerCase()}`, companyName: c, demo: side, postedBy: "demo-markt@beispiel.de", title: "", kind, date: day(d), start, end, pay, spots, mode, note, material: true, city, zip, lat, lng, address: `Musterstraße 5, ${zip} ${city}`, site: "Beispiel-Objekt", createdAt: at(h), agreed: { v: 1, at: at(h) }, bookings,
  });
  const anna: Person = { email: "demo-anna@beispiel.de", name: "Anna Wolf", avatarUrl: "/kugel/p19.webp", zip: "84028", city: "Landshut", lat: 48.54, lng: 12.15, radiusKm: 25, kinds: ["glas", "unterhalt"], about: "Seit acht Jahren Glas und Fassade, eigenes Auto und Leitern.", years: 8, gear: ["auto", "leiter", "mittel"], langs: ["de", "pl"], insured: true, active: true, demo: true, createdAt: at(4000) };
  const tom: Person = { email: "demo-tom@beispiel.de", name: "Tom Berger", avatarUrl: "/kugel/p23.webp", zip: "84030", city: "Ergolding", lat: 48.57, lng: 12.17, radiusKm: 50, kinds: ["grund", "bau"], about: "Grundreinigung mit eigener Einscheibe.", years: 5, gear: ["auto", "einscheibe", "sauger"], langs: ["de"], insured: true, active: true, demo: true, createdAt: at(2500) };
  // Das Beispiel-Konto „selbstständig" hat schon einen fertigen Auftritt.
  const alex: Person = { email: demoAccounts(side.slice(5)).free, name: "Alex Beispiel", avatarUrl: "/kugel/p01.webp", zip: "84028", city: "Landshut", lat: 48.54, lng: 12.15, radiusKm: 50, kinds: [], about: "Unterhalt und Glas, eigenes Auto.", active: true, demo: side, createdAt: at(3000), years: 6, gear: ["auto", "sauger", "leiter"], langs: ["de", "en"], insured: true, days: [0, 1, 2, 3, 4], slots: ["tag", "abend"], minRate: 23 };
  const b = (p: Person, status: Booking["status"], h: number, stars?: number): Booking => ({ email: p.email, name: p.name, size: 1, status, at: at(h), messages: [], ...(stars ? { forWorker: { stars, at: at(h) }, forLead: { stars: 5, at: at(h) } } : {}) });
  const list: Gig[] = hasMarket ? [] : [
    row("Isar Objektservice", "unterhalt", 1, "17:00", "20:00", { type: "stunde", amount: 24 }, 2, "sofort", "Landshut", "84028", 48.537, 12.152, "Zwei Etagen Büro, Müll, Küche und WC. Schlüssel liegt im Tresor.", 1),
    row("Glanz und Klar", "glas", 2, "08:00", "14:00", { type: "fest", amount: 260 }, 1, "auswahl", "Ergolding", "84030", 48.575, 12.17, "Schaufenster innen und außen, rund 90 Quadratmeter.", 3),
    row("Isar Objektservice", "treppenhaus", 2, "09:00", "11:30", { type: "stunde", amount: 22.5 }, 1, "sofort", "Altdorf", "84032", 48.555, 12.11, "Fünf Stockwerke, Aufzug vorhanden.", 5),
    row("Neubau Team Süd", "bau", 4, "07:00", "15:00", { type: "stunde", amount: 27 }, 4, "auswahl", "Moosburg", "85368", 48.47, 11.938, "Bauendreinigung in sechs Wohnungen. Gern als Team.", 8),
    row("Glanz und Klar", "grund", 5, "18:00", "22:00", { type: "fest", amount: 190 }, 2, "sofort", "Vilsbiburg", "84137", 48.449, 12.356, "Praxisboden strippen und neu beschichten, Maschine ist da.", 12),
    row("Isar Objektservice", "sonder", 7, "10:00", "13:00", { type: "stunde", amount: 30 }, 1, "auswahl", "Dingolfing", "84130", 48.63, 12.5, "Polster in einem Wartezimmer.", 20),
    row("Glanz und Klar", "unterhalt", -6, "06:00", "09:00", { type: "stunde", amount: 22 }, 2, "sofort", "Landshut", "84034", 48.53, 12.13, "", 200, [b(anna, "bestaetigt", 190, 5), b(tom, "bestaetigt", 188, 4)]),
    row("Isar Objektservice", "glas", -10, "08:00", "12:00", { type: "fest", amount: 150 }, 1, "sofort", "Landshut", "84028", 48.54, 12.15, "", 300, [b(anna, "bestaetigt", 290, 5)]),
    row("Glanz und Klar", "treppenhaus", -3, "08:00", "12:00", { type: "stunde", amount: 24 }, 1, "sofort", "Landshut", "84028", 48.54, 12.15, "", 120, [b(alex, "bestaetigt", 110, 5)]),
    row("Isar Objektservice", "grund", -12, "16:00", "21:00", { type: "stunde", amount: 26 }, 1, "sofort", "Ergolding", "84030", 48.57, 12.17, "", 340, [b(alex, "bestaetigt", 330, 4)]),
  ];
  if (own && s && !hasOwn) {
    list.push({ ...row("x", "grund", 3, "16:00", "20:00", { type: "stunde", amount: 25 }, 2, "auswahl", s.city || "Landshut", s.zip || "84028", s.lat, s.lng, "Grundreinigung im Wartebereich, Maschine steht bereit.", 2, [b(anna, "angefragt", 1), { ...b(tom, "angefragt", 0.4), messages: [{ by: tom.email, name: tom.name, text: "Ich bringe meine eigene Einscheibe mit.", at: at(0.3) }] }]), companyId: own.id, companyName: own.name, postedBy: own.ownerEmail, site: s.name, address: s.address });
  }
  await Promise.all([...list.map((g) => putJson(`tmax/market/gigs/${g.id}.json`, g)), ...(hasMarket ? [] : [anna, tom, alex]).map((p) => putJson(`tmax/market/people/${encodeURIComponent(p.email)}.json`, p))]);
}
