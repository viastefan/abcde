import { NextResponse } from "next/server";
import { findAddresses, reverse, type Addr, type Bias } from "@/lib/geocode";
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
export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const sp = new URL(req.url).searchParams;
  const raw = (sp.get("q") || "").trim().slice(0, 80);
  const me = await findUser(session.email);
  const admin = me ? await adminCompanyOf(me) : null;

  const isAdmin = Boolean(admin);
  // „Ich stehe am Objekt": Adresse zum eigenen Punkt (nur die Leitung, lib/geocode reverse).
  if (sp.get("rev") === "1") {
    const la = Number(sp.get("lat")), lo = Number(sp.get("lng"));
    if (!admin || !(la > 45.5 && la < 55.5 && lo > 5.5 && lo < 17.5)) return NextResponse.json({ here: null });
    return NextResponse.json({ here: await reverse(la, lo) });
  }
  if (raw.startsWith("@")) {
    if (!admin) return NextResponse.json({ admin: false, results: [], addresses: [], customers: [] });
    const q = raw.slice(1).toLowerCase();
    const [cust, members] = await Promise.all([listCustomers(admin.id).catch(() => []), companyMembers(admin.id).catch(() => [])]);
    const list = [
      ...cust.map((c) => ({ id: c.id, name: c.name, sub: [c.street, [c.zip, c.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || c.contact || "" })),
      ...members
        .filter((m) => m.memberRole === "client")
        .map((m) => ({ id: m.email, name: m.name || m.email, sub: "Kunde in Stundello" })),
    ]
      .filter((c) => !q || c.name.toLowerCase().includes(q))
      .slice(0, 8);
    return NextResponse.json({ admin: true, results: [], addresses: [], customers: list });
  }

  const results = searchPlaces(raw, 6);
  const la = Number(sp.get("lat"));
  const lo = Number(sp.get("lng"));
  const bias: Bias = Number.isFinite(la) && Number.isFinite(lo) && sp.get("lat") && sp.get("lng") && Math.abs(la) <= 90 && Math.abs(lo) <= 180 ? { lat: la, lng: lo } : null;
  let addresses: Addr[] = [];
  if (admin && sp.get("addr") === "1" && raw.length >= 3) {
    addresses = await findAddresses(raw, bias);
  }
  return NextResponse.json({ admin: isAdmin, results, addresses, customers: [] });
}
