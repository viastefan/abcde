import rawAtCh from "./places-atch.json";
import rawDe from "./places-de.json";
import { cleanRegion, DEFAULT_REGION, RULES, STATES, type Country, type Region } from "./region";
import type { Company, PlanningSettings } from "./types";

/* Die deutsche Ortsliste trägt die Länder teils auf Englisch. */
const EN: Record<string, string> = { Bavaria: "BY", "Land Berlin": "BE", "Lower Saxony": "NI", "Mecklenburg-Western Pomerania": "MV", Saxony: "SN", "Saxony-Anhalt": "ST", Thuringia: "TH" };
const idOf = (country: Country, name: string) => STATES[country].find(([, n]) => n === name)?.[0] || EN[name];
const DE = rawDe as unknown as [string, string, string, number, number][];
const ATCH = rawAtCh as unknown as [string, string, string, number, number, "AT" | "CH"][];

/** Region zu Koordinaten: der nächste bekannte Ort zählt. */
export function regionAt(lat: number, lng: number): Region | null {
  let best = Infinity;
  let hit: Region | null = null;
  const k = Math.cos((lat * Math.PI) / 180);
  const look = (country: Country, name: string, a: number, b: number) => {
    const d = (a - lat) ** 2 + ((b - lng) * k) ** 2;
    if (d >= best) return;
    const state = idOf(country, name);
    if (state) {
      best = d;
      hit = { country, state };
    }
  };
  for (const r of DE) look("DE", r[2], r[3], r[4]);
  for (const r of ATCH) look(r[5], r[2], r[3], r[4]);
  // Weiter als rund 50 km vom nächsten Ort: nicht raten.
  return best < 0.2 ? hit : null;
}

const guessed = new Map<string, Region>();

/** Region der Firma: gewählt, sonst aus dem ersten Objekt mit Standort, sonst Bayern. */
export function regionOf(company: Company | null | undefined): Region {
  const chosen = cleanRegion(company?.region);
  if (chosen) return chosen;
  const s = company?.sites?.find((x) => typeof x.lat === "number" && typeof x.lng === "number");
  if (!s) return DEFAULT_REGION;
  const key = `${s.lat},${s.lng}`;
  const r = guessed.get(key) || regionAt(s.lat!, s.lng!) || DEFAULT_REGION;
  guessed.set(key, r);
  return r;
}

/** Vorschlag beim ersten Besuch aus der Verbindung (Vercel), ohne Standort-Frage. */
export function regionFromHeaders(h: Headers): Region | null {
  const country = h.get("x-vercel-ip-country");
  const state = h.get("x-vercel-ip-country-region");
  return cleanRegion({ country, state }) || (country === "AT" ? { country: "AT", state: "9" } : country === "CH" ? { country: "CH", state: "ZH" } : null);
}

/** Planungs-Werte, die sich aus dem Land ergeben, solange die Firma nichts eigenes gesetzt hat. */
export function countryPlanning(company: Company | null | undefined): Partial<PlanningSettings> {
  const { country } = regionOf(company);
  return { restHours: RULES[country].restHours, weeklyCapHours: RULES[country].weeklyCap, country };
}
