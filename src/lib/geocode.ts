/** Adresse → Koordinaten: Google Places mit Schlüssel, sonst Photon (OpenStreetMap). */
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
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lang=de&bbox=5.8,45.8,17.2,55.1${bias ? `&lat=${bias.lat}&lon=${bias.lng}` : ""}`;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 2500);
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { "User-Agent": "Schifta/1.0" }, next: { revalidate: 86400 } });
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
    return out.slice(0, 6);
  } catch {
    return [];
  } finally {
    clearTimeout(t);
  }
}

/** Genaue Adresse (mit Hausnummer) zu einem Punkt, sonst null: ein geratener Ort würde Starts falsch markieren. */
export async function geocode(address: string): Promise<Addr | null> {
  const q = address.trim();
  if (q.length < 5 || !/\d/.test(q)) return null;
  const list = (await google(q, null)).concat(await photon(q, null));
  return list.find((a) => /\d/.test(a.street || "")) || null;
}
