import { NextResponse } from "next/server";
import { searchPlaces } from "@/lib/places";
import { currentUser } from "@/lib/session";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers } from "@/lib/company";
import { listCustomers } from "@/lib/customers";

/**
 * Orts- und Kundensuche für „Ort oder Kunde" (14.12.2026).
 *  - Orte: PLZ/Orte DE (23k) + Orte AT/CH (GeoNames, CC BY 4.0), lokal.
 *  - Adressen (nur Admin/Inhaber, `addr=1`): Straßen + Hausnummern im
 *    DACH-Raum über Photon (OpenStreetMap, photon.komoot.io), mit
 *    kurzer Zeitgrenze — fällt die Abfrage aus, bleiben die Orte.
 *  - Kunden (nur Admin/Inhaber, Suche beginnt mit „@"): Kunden der
 *    Firma + Mitglieder in der Rolle Kunde.
 * Nur eingeloggt; Rolle und Firma kommen vom Server, nie aus der Anfrage.
 */
type Addr = { label: string; street?: string; zip?: string; city?: string; country?: string; lat: number; lng: number };

const DACH = new Set(["DE", "AT", "CH"]);

async function photon(q: string): Promise<Addr[]> {
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lang=de&bbox=5.8,45.8,17.2,55.1`;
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
      out.push({ label, street: street || undefined, zip: p.postcode, city, country: cc, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] });
    }
    return out.slice(0, 6);
  } catch {
    return [];
  } finally {
    clearTimeout(t);
  }
}

export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const raw = (sp.get("q") || "").trim().slice(0, 80);
  const me = await findUser(session.email);
  const admin = me ? await adminCompanyOf(me) : null;

  const isAdmin = Boolean(admin);
  if (raw.startsWith("@")) {
    if (!admin) return NextResponse.json({ admin: false, results: [], addresses: [], customers: [] });
    const q = raw.slice(1).toLowerCase();
    const [cust, members] = await Promise.all([listCustomers(admin.id).catch(() => []), companyMembers(admin.id).catch(() => [])]);
    const list = [
      ...cust.map((c) => ({ id: c.id, name: c.name, sub: [c.street, [c.zip, c.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || c.contact || "" })),
      ...members
        .filter((m) => m.memberRole === "client")
        .map((m) => ({ id: m.email, name: m.name || m.email, sub: "Kunde in Schifta" })),
    ]
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .slice(0, 8);
    return NextResponse.json({ admin: true, results: [], addresses: [], customers: list });
  }

  const results = searchPlaces(raw, 6);
  const addresses = admin && sp.get("addr") === "1" && raw.length >= 4 ? await photon(raw) : [];
  return NextResponse.json({ admin: isAdmin, results, addresses, customers: [] });
}
