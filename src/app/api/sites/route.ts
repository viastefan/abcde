import { logged, von } from "@/lib/logged";
import { after, NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { isClientOf, ownSites } from "@/lib/client-gate";
import { companyMembers, companyOfOwner, companyOfUser , adminCompanyOf } from "@/lib/company";
import { entriesAt } from "@/lib/workdata";
import type { Company } from "@/lib/types";
import { storePhoto } from "@/lib/photos";
import { autoImageNow, fillStreetImages, listSites, shownImage, siteSlug, STOCK_IMAGES, stockFor, upsertSite } from "@/lib/sites";
import { currentUser } from "@/lib/session";
import { linkSite } from "@/lib/sitelink";
import { reverse } from "@/lib/geocode";

/**
 * Objekte (Sites): Firmenmitglieder lesen die Objekt-Daten (Bild +
 * Adresse für die Orts-Schilder), Admins pflegen sie — Bild-Upload
 * als Data-URL über denselben Foto-Speicher wie Profilbilder.
 */
export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ sites: [] });
  // Auftraggeber: nur die eigenen Objekte, nie die anderer Kunden der Firma.
  const client = isClientOf(me, company);
  const known = client ? ownSites(me, company.sites) : company.sites || [];
  const allowed = new Set(known.map((k) => siteSlug(k.name || "")));
  const withAddress = new Set(known.filter((k) => k.address || k.street || k.city).map((k) => siteSlug(k.name || "")));
  const sites = (await listSites(company.id)).filter((s) => !client || allowed.has(s.slug)).map((s) => ({ ...s, imageUrl: shownImage(s, withAddress.has(s.slug)), imageOff: s.imageUrl === "" || undefined }));
  // Objekte ohne eigenen Datensatz (Firma angelegt, Import, Demo) zeigen trotzdem ein passendes Bild.
  const have = new Set(sites.map((s) => s.slug));
  for (const k of known) {
    const slug = siteSlug(k.name || "");
    const address = k.address || [k.street, [k.zip, k.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") || undefined;
    if (slug && !have.has(slug)) sites.push({ name: k.name, slug, address, imageUrl: address ? stockFor(k.name) : undefined, imageOff: undefined, updatedAt: "" });
  }
  // Ohne Karten-Schlüssel gar nicht erst fragen, sonst gälte die Adresse als geprüft.
  if (process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) after(() => fillStreetImages(company.id, company.sites || []).catch(() => undefined));
  return NextResponse.json({ sites, ...(client ? { next: await nextVisits(company, known.map((k) => k.name)) } : {}) });
}

/**
 * Auftraggeber: die kommenden Termine an den eigenen Objekten (Widget und Nello, M7/M23). Nur Objekt, Tag und Uhrzeit,
 * nie wer kommt, und nichts an fremden Objekten.
 */
async function nextVisits(company: Company, names: string[]) {
  const own = new Map(names.map((n) => [n.trim().toLowerCase(), n]));
  if (!own.size) return [];
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
  const team = (await companyMembers(company.id)).filter((m) => m.memberRole !== "client").map((m) => m.email);
  const plans = await Promise.all([...new Set([company.ownerEmail, ...team].map((e) => e.toLowerCase()))].map((e) => entriesAt(company.id, e).catch(() => [])));
  const seen = new Map<string, { site: string; date: string; startTime: string; endTime: string }>();
  for (const e of plans.flat()) {
    const site = own.get((e.label || e.title || "").trim().toLowerCase());
    if (!site || e.date < today) continue;
    seen.set(`${e.date}|${e.startTime}|${e.endTime}|${site}`, { site, date: e.date, startTime: e.startTime, endTime: e.endTime });
  }
  return [...seen.values()].sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`)).slice(0, 6);
}

/**
 * Nur Punkte im DACH-Raum, sonst wird die Adresse selbst nachgeschlagen.
 * Ein Treffer ohne Straße ist nur ein Ort („84503 Altötting"): die Ortsmitte liegt oft Kilometer neben dem Objekt
 * und machte aus „am Parkplatz" ein „2,3 km entfernt" (Stefan, 29.12.2026). Dann merken wir uns den Ort, aber keinen Punkt.
 * `here` heißt: die Leitung steht am Objekt und hat „Hier bin ich" getippt. Der Punkt gilt als genau.
 */
function readSpot(v?: { lat?: unknown; lng?: unknown; street?: unknown; zip?: unknown; city?: unknown; here?: unknown }) {
  const lat = Number(v?.lat), lng = Number(v?.lng);
  if (!v || !(lat > 45.5 && lat < 55.5 && lng > 5.5 && lng < 17.5)) return undefined;
  const t = (x: unknown, n: number) => (typeof x === "string" && x.trim() ? x.trim().slice(0, n) : undefined);
  const street = t(v.street, 120);
  if (v.here === true) return { lat, lng, street, zip: t(v.zip, 10), city: t(v.city, 80), pinned: true };
  if (!street) return { lat: 0, lng: 0, zip: t(v.zip, 10), city: t(v.city, 80) };
  return { lat, lng, street, zip: t(v.zip, 10), city: t(v.city, 80) };
}

async function runPost(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me || me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const company = await adminCompanyOf(me);
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 404 });
  const body = (await req.json().catch(() => null)) as {
    name?: string;
    address?: string;
    note?: string;
    /** Gewählter Treffer der Adresssuche. */
    spot?: { lat?: unknown; lng?: unknown; street?: unknown; zip?: unknown; city?: unknown; here?: unknown };
    icon?: string;
    color?: string;
    imageDataUrl?: string;
    /** "auto" (Bild vom Ort), "none" (nur das Zeichen) oder "stock:<name>" (Nellos Zuordnung). */
    image?: string;
  } | null;
  const name = String(body?.name || "").trim();
  if (!name) return NextResponse.json({ error: "Objekt-Name fehlt." }, { status: 400 });
  let imageUrl: string | null | undefined;
  const stock = /^stock:([a-z0-9-]+)$/.exec(String(body?.image || ""))?.[1];
  if (body?.image === "auto") imageUrl = null;
  else if (body?.image === "none") imageUrl = "";
  else if (stock && STOCK_IMAGES.has(stock)) imageUrl = `/photos/${stock}.jpg`;
  if (body?.imageDataUrl) {
    imageUrl = await storePhoto(`tmax/sites/${company.id}`, body.imageDataUrl);
    if (!imageUrl) return NextResponse.json({ error: "Dieses Bild geht nicht. Nimm ein anderes Foto." }, { status: 400 });
  }
  // „Hier bin ich": die Adresse zum Punkt suchen wir selbst, damit niemand tippen muss.
  const spot = readSpot(body?.spot);
  if (spot?.pinned && !spot.street) {
    const found = await reverse(spot.lat, spot.lng);
    if (found) Object.assign(spot, { street: found.street, zip: found.zip || spot.zip, city: found.city || spot.city });
  }
  const typed = String(body?.address || "").trim();
  const address = typed || (spot?.pinned ? [spot.street, [spot.zip, spot.city].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "") || undefined;
  const site = await upsertSite(company.id, {
    name,
    address,
    note: body?.note,
    icon: body?.icon,
    color: body?.color,
    ...(imageUrl !== undefined ? { imageUrl } : {}),
  });
  await linkSite(company.id, { name, address, spot });
  // Adresse erkannt oder importiert: Nello holt das Außenbild gleich (Google), sonst passt es nach Branche.
  if (!site.imageUrl && site.imageUrl !== "") await autoImageNow(company.id, name, site.address);
  const fresh = (await listSites(company.id)).find((x) => x.slug === site.slug) || site;
  return NextResponse.json({ site: { ...fresh, imageUrl: shownImage(fresh, Boolean((company.sites || []).find((k) => siteSlug(k.name || "") === fresh.slug && (k.address || k.street || k.city)))), imageOff: fresh.imageUrl === "" || undefined } });
}

export const POST = logged("objekt", runPost, (b) => `Objekt gespeichert${von(b.name, (b.site as Record<string, unknown>)?.name)}`);
