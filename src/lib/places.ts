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

export type Place = {
  zip: string;
  place: string;
  state: string;
  lat: number;
  lng: number;
};

type Row = [string, string, string, number, number];

const ROWS = rawData as unknown as Row[];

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
const INDEX: { place: Place; normPlace: string }[] = ROWS.map((r) => ({
  place: { zip: r[0], place: r[1], state: r[2], lat: r[3], lng: r[4] },
  normPlace: norm(r[1]),
}));

/**
 * Ortssuche: Ziffern → PLZ-Präfix; Text → Ortsname (Präfix-Treffer
 * zuerst, dann Enthält-Treffer). Maximal `limit` Ergebnisse.
 */
export function searchPlaces(query: string, limit = 8): Place[] {
  const q = query.trim();
  if (q.length < 2) return [];
  if (/^\d+$/.test(q)) {
    const out: Place[] = [];
    for (const row of ROWS) {
      if (row[0].startsWith(q)) {
        out.push({ zip: row[0], place: row[1], state: row[2], lat: row[3], lng: row[4] });
        if (out.length >= limit) break;
      }
    }
    return out;
  }
  const nq = norm(q);
  if (nq.length < 2) return [];
  const prefix: Place[] = [];
  const contains: Place[] = [];
  for (const entry of INDEX) {
    if (entry.normPlace.startsWith(nq)) prefix.push(entry.place);
    else if (entry.normPlace.includes(nq)) contains.push(entry.place);
    if (prefix.length >= limit) break;
  }
  return [...prefix, ...contains].slice(0, limit);
}
