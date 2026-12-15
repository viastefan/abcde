/**
 * Ortsdatenbank (Postleitzahlen + Orte in Deutschland) — Grundlage für
 * die Orts-Auswahl bei Einsatzorten: Orte werden mit echten Daten
 * (PLZ, Ort, Bundesland, Koordinaten) eingetragen und ausgewählt,
 * statt Koordinaten von Hand zu tippen.
 *
 * Datenquelle: GeoNames (geonames.org), aufbereitet im offenen
 * GitHub-Datensatz „postal-codes-json-xml-csv" von zauberware
 * (github.com/zauberware/postal-codes-json-xml-csv, Datenstand 2026-11).
 * Lizenz: Creative Commons Attribution 4.0 (CC BY 4.0) — die
 * Namensnennung steht an der Auswahl-Komponente und in den Lizenzen.
 * Umfang: 23.296 PLZ-Orts-Paare, Koordinaten = Ortsmittelpunkt
 * (GeoNames-Genauigkeit) — der Start-Radius des Objekts fängt das ab.
 */
import rawData from "./places-de.json";
// Österreich + Schweiz (14.12.2026): Orte mit Koordinaten aus GeoNames
// (npm-Paket „cities.json", CC BY 4.0), ohne PLZ — DACH ist unser Gebiet.
import rawAtCh from "./places-atch.json";

export type Place = {
  zip: string;
  place: string;
  state: string;
  lat: number;
  lng: number;
  /** Land (DE, AT, CH). */
  country?: "DE" | "AT" | "CH";
};

type Row = [string, string, string, number, number];

/* Großkunden-PLZ (Firmen, Ämter, Banken, Kliniken) sind keine Orte —
   raus. Echte Orte mit solchen Wortteilen bleiben (Liste unten). */
const NOT_A_PLACE = ["gmbh", "agentur", "amt", "kasse", "versicherung", "bank", "bibliothek", "verlag", "universit", "hochschule", "ministerium", "klinik", "rundfunk", "telekom", "verwaltung", "postfach", "stiftung", "gericht", "kammer", "polizei", "regierung", "landw.", "aufsicht", "&", "verband", "werke", "zentrale", " ag", " kg", "e.v.", "deutsche ", "bundes", "landes"];
const REAL_TOWNS = new Set(["Amtsberg", "Amtzell", "Freiamt", "Freigericht", "Hohenkammer", "Kammerforst", "Kammerstein", "Kasseburg", "Kasseedorf", "Kassel", "Landesbergen", "Linsengericht", "Maikammer", "Niederkassel", "Samtens"]);
const isPlace = (name: string) => REAL_TOWNS.has(name) || !NOT_A_PLACE.some((x) => name.toLowerCase().includes(x));
const ROWS = (rawData as unknown as Row[]).filter((r) => isPlace(r[1]));

/** Suchform: klein, Umlaute aufgelöst (München → munchen), Zeichen weg. */
function norm(value: string): string {
  return value
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Normalisierte Ortsnamen einmalig vorberechnen (23k Einträge, serverseitig).
const STATE_DE: Record<string, string> = {
  Bavaria: "Bayern",
  "Lower Saxony": "Niedersachsen",
  "Mecklenburg-Western Pomerania": "Mecklenburg-Vorpommern",
  Saxony: "Sachsen",
  "Saxony-Anhalt": "Sachsen-Anhalt",
  Thuringia: "Thüringen",
  "Land Berlin": "Berlin",
};

const INDEX: { place: Place; normPlace: string }[] = [
  ...ROWS.map((r) => ({
    place: { zip: r[0], place: r[1], state: STATE_DE[r[2]] || r[2], lat: r[3], lng: r[4], country: "DE" as const },
    normPlace: norm(r[1]),
  })),
  ...(rawAtCh as unknown as [string, string, string, number, number, "AT" | "CH"][]).map((r) => ({
    place: { zip: r[0], place: r[1], state: r[2], lat: r[3], lng: r[4], country: r[5] },
    normPlace: norm(r[1]),
  })),
];

/**
 * Ortssuche: Ziffern → PLZ-Präfix; Text → Ortsname (Präfix-Treffer
 * zuerst, dann Enthält-Treffer). Maximal `limit` Ergebnisse.
 */
/** Nächster Ort zu Koordinaten (nur Deutschland, Ortsmitte). */
export function nearestPlace(lat: number, lng: number): string {
  let best = "", d = Infinity;
  const k = Math.cos((lat * Math.PI) / 180);
  for (const r of ROWS) {
    const x = (r[4] - lng) * k, y = r[3] - lat, q = x * x + y * y;
    if (q < d) { d = q; best = r[1]; }
  }
  return d < 0.1 ? best : "";
}

export function searchPlaces(query: string, limit = 8): Place[] {
  const q = query.trim();
  if (q.length < 2) return [];
  if (/^\d+$/.test(q)) {
    const out: Place[] = [];
    for (const row of ROWS) {
      if (row[0].startsWith(q)) {
        out.push({ zip: row[0], place: row[1], state: STATE_DE[row[2]] || row[2], lat: row[3], lng: row[4], country: "DE" });
        if (out.length >= limit) break;
      }
    }
    return out;
  }
  const nq = norm(q);
  if (nq.length < 2) return [];
  const exact: Place[] = [];
  const prefix: Place[] = [];
  const contains: Place[] = [];
  const seen = new Set<string>();
  for (const entry of INDEX) {
    const k = `${entry.place.country}|${entry.normPlace}`;
    if (entry.normPlace === nq) {
      if (!seen.has(k)) exact.push(entry.place);
      seen.add(k);
    } else if (entry.normPlace.startsWith(nq)) {
      if (!seen.has(k)) prefix.push(entry.place);
      seen.add(k);
    } else if (contains.length < limit && entry.normPlace.includes(nq)) {
      if (!seen.has(k)) contains.push(entry.place);
      seen.add(k);
    }
  }
  prefix.sort((a, b) => a.place.length - b.place.length);
  return [...exact, ...prefix, ...contains].slice(0, limit);
}
