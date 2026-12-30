/** Adresse → Koordinaten: Google Places mit Schlüssel, sonst Photon (OpenStreetMap). */
import { searchPlaces } from "./places";

export type Addr = { label: string; name?: string; street?: string; zip?: string; city?: string; country?: string; lat: number; lng: number };

const DACH = new Set(["DE", "AT", "CH"]);

export type Bias = { lat: number; lng: number } | null;

/** Google Places (Text Search, neue API) — nur wenn ein Server-Schlüssel
 *  gesetzt ist (GOOGLE_PLACES_API_KEY oder GOOGLE_MAPS_API_KEY). Findet
 *  Firmen, Objekte und Adressen wie Google Maps. Fällt etwas aus, bleibt
 *  Photon (OpenStreetMap) als Rückfall. */
export async function google(q: string, bias: Bias): Promise<Addr[]> {
  const key = process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_MAPS_API_KEY || "";
  if (!key) return [];
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 2500);
  try {
    const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      signal: ctrl.signal,
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask": "places.displayName,places.formattedAddress,places.addressComponents,places.location",
      },
      body: JSON.stringify({
        textQuery: q,
        languageCode: "de",
        regionCode: "DE",
        pageSize: 6,
        ...(bias ? { locationBias: { circle: { center: { latitude: bias.lat, longitude: bias.lng }, radius: 50000 } } } : {}),
      }),
    });
    if (!res.ok) return [];
    const j = (await res.json()) as {
      places?: {
        displayName?: { text?: string };
        addressComponents?: { longText?: string; shortText?: string; types?: string[] }[];
        location?: { latitude: number; longitude: number };
      }[];
    };
    const out: Addr[] = [];
    for (const p of j.places || []) {
      if (!p.location) continue;
      const comp = (type: string) => p.addressComponents?.find((c) => c.types?.includes(type));
      const cc = (comp("country")?.shortText || "").toUpperCase();
      if (cc && !DACH.has(cc)) continue;
      const route = comp("route")?.longText || "";
      const nr = comp("street_number")?.longText || "";
      const street = [route, nr].filter(Boolean).join(" ");
      const zip = comp("postal_code")?.longText || "";
      const city = comp("locality")?.longText || comp("postal_town")?.longText || comp("sublocality")?.longText || "";
      const name = p.displayName?.text || "";
      const head = name && name !== street ? name : street;
      if (!head) continue;
      const label = [head, [street && head !== street ? street : "", [zip, city].filter(Boolean).join(" ")].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
      if (out.some((o) => o.label === label)) continue;
      out.push({ label, name: name && name !== street ? name : undefined, street: street || undefined, zip, city, country: cc || "DE", lat: p.location.latitude, lng: p.location.longitude });
    }
    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(t);
  }
}

export async function photon(q: string, bias: Bias): Promise<Addr[]> {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=15&lang=de&bbox=5.8,45.8,17.2,55.1${bias ? `&lat=${bias.lat}&lon=${bias.lng}` : ""}`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 2500);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { "User-Agent": "Stundello/1.0" }, next: { revalidate: 86400 } });
    if (!res.ok) return [];
    const j = (await res.json()) as {
      features?: { geometry: { coordinates: [number, number] }; properties: Record<string, string> }[];
    };
    const out: Addr[] = [];
    for (const f of j.features || []) {
      const p = f.properties || {};
      const cc = (p.countrycode || "").toUpperCase();
      if (!DACH.has(cc)) continue;
      const street = [p.street || (p.type === "street" ? p.name : ""), p.housenumber].filter(Boolean).join(" ");
      const city = p.city || p.town || p.village || p.district || "";
      const head = p.name && p.name !== p.street && p.type !== "street" && p.type !== "house" ? p.name : street;
      if (!head) continue;
      const label = [head, [p.postcode, city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
      if (out.some((o) => o.label === label)) continue;
      const poi = p.name && p.type !== "street" && p.type !== "house" && p.name !== p.street ? p.name : undefined;
      out.push({ label, name: poi, street: street || undefined, zip: p.postcode, city, country: cc, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] });
    }
    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(t);
  }
}

const flat = (v: string) =>
  v.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/strasse\b/g, "str").replace(/[^a-z0-9]+/g, " ").trim();

/** Wie gut passt ein Treffer zu den getippten Wörtern? Reihenfolge und Umlaute sind egal. */
export function fit(a: Addr, q: string): number {
  const hay = ` ${flat([a.name, a.street, a.zip, a.city, a.label].filter(Boolean).join(" "))}`;
  const words = flat(q).split(" ").filter(Boolean);
  if (!words.length) return 0;
  return words.reduce((n, w) => n + (hay.includes(` ${w}`) ? 1 : hay.includes(w) && w.length > 3 ? 0.6 : 0), 0) / words.length;
}

/**
 * Steckt ein Ort in der Eingabe („Altötting injoy", „injoy 84503"), gibt es ihn
 * getrennt vom Rest zurück: dann lässt sich der Rest rund um diesen Ort suchen.
 */
export function splitTown(q: string): { rest: string; at: { lat: number; lng: number } } | null {
  const words = q.split(/[\s,]+/).filter(Boolean).slice(0, 8);
  if (words.length < 2) return null;
  for (let len = Math.min(3, words.length - 1); len >= 1; len--) {
    // Orte stehen meist am Ende oder am Anfang.
    for (const i of [words.length - len, 0]) {
      const town = words.slice(i, i + len).join(" ");
      if (town.length < 3 || (/^\d+$/.test(town) && town.length < 4)) continue;
      const hit = searchPlaces(town, 1)[0];
      if (!hit || (hit.zip !== town && flat(hit.place) !== flat(town))) continue;
      const rest = [...words.slice(0, i), ...words.slice(i + len)].join(" ");
      if (rest.length >= 2) return { rest, at: { lat: hit.lat, lng: hit.lng } };
    }
  }
  return null;
}

/** Adressen, Firmen und Objekte in DACH. Mehrere Anläufe, das Passendste zuerst. */
export async function findAddresses(q: string, bias: Bias, limit = 7): Promise<Addr[]> {
  const town = splitTown(q);
  const [g, whole, near] = await Promise.all([google(q, bias), photon(q, town?.at ?? bias), town ? photon(town.rest, town.at) : Promise.resolve([])]);
  const at = town?.at ?? bias;
  const far = (a: Addr) => (at ? Math.hypot(a.lat - at.lat, (a.lng - at.lng) * 0.67) : 0);
  const seen = new Set<string>();
  return [...g, ...near, ...whole]
    .filter((a) => {
      const k = flat([a.name || "", a.street || "", a.zip || a.city || ""].join(" "));
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    // Rund um den genannten Ort zählt der Ort als getroffen (Nachbarort, anderer Ortsteil).
    .map((a, i) => ({ a, s: (town && far(a) < 0.15 ? Math.max(fit(a, q), fit(a, town.rest) * 0.95) : fit(a, q)) + (g.includes(a) ? 0.3 : 0) - Math.min(far(a), 4) * 0.05 - i * 0.002 }))
    .filter((x) => x.s > 0.2)
    .sort((x, y) => y.s - x.s)
    .slice(0, limit)
    .map((x) => x.a);
}

/** Genaue Adresse (mit Hausnummer) zu einem Punkt, sonst null: ein geratener Ort würde Starts falsch markieren. */
export async function geocode(address: string): Promise<Addr | null> {
  const q = address.trim();
  if (q.length < 5 || !/\d/.test(q)) return null;
  const list = (await google(q, null)).concat(await photon(q, null));
  return list.find((a) => /\d/.test(a.street || "")) || null;
}

/** Punkt → Adresse („Hier bin ich" beim Objekt). Fällt die Abfrage aus, bleibt der Punkt ohne Adresse. */
export async function reverse(lat: number, lng: number): Promise<Addr | null> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 2500);
  try {
    const res = await fetch(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&lang=de&limit=1`, { signal: ctrl.signal, headers: { "User-Agent": "Stundello/1.0" } });
    if (!res.ok) return null;
    const p = ((await res.json()) as { features?: { properties: Record<string, string> }[] }).features?.[0]?.properties;
    if (!p) return null;
    const street = [p.street || (p.type === "street" ? p.name : ""), p.housenumber].filter(Boolean).join(" ");
    const city = p.city || p.town || p.village || p.district || "";
    const name = p.name && p.type !== "street" && p.type !== "house" && p.name !== p.street ? p.name : undefined;
    return { label: [street, [p.postcode, city].filter(Boolean).join(" ")].filter(Boolean).join(", "), name, street: street || undefined, zip: p.postcode, city, country: (p.countrycode || "").toUpperCase(), lat, lng };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}
