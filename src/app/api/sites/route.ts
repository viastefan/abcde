import { logged, von } from "@/lib/logged";
import { after, NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfOwner, companyOfUser , adminCompanyOf } from "@/lib/company";
import { storePhoto } from "@/lib/photos";
import { autoImageNow, fillStreetImages, listSites, shownImage, STOCK_IMAGES, upsertSite } from "@/lib/sites";
import { currentUser } from "@/lib/session";
import { linkSite } from "@/lib/sitelink";

/**
 * Objekte (Sites): Firmenmitglieder lesen die Objekt-Daten (Bild +
 * Adresse für die Orts-Schilder), Admins pflegen sie — Bild-Upload
 * als Data-URL über denselben Foto-Speicher wie Profilbilder.
 */
export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Konto nicht gefunden." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ sites: [] });
  const sites = (await listSites(company.id)).map((s) => ({ ...s, imageUrl: shownImage(s), imageOff: s.imageUrl === "" || undefined }));
  // Ohne Karten-Schlüssel gar nicht erst fragen, sonst gälte die Adresse als geprüft.
  if (process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY) after(() => fillStreetImages(company.id, company.sites || []).catch(() => undefined));
  return NextResponse.json({ sites });
}

async function runPost(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me || me.role !== "lead") return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });
  const company = await adminCompanyOf(me);
  if (!company) return NextResponse.json({ error: "Keine Firma." }, { status: 404 });
  const body = (await req.json().catch(() => null)) as {
    name?: string;
    address?: string;
    note?: string;
    icon?: string;
    color?: string;
    imageDataUrl?: string;
    /** "auto" (Bild vom Ort), "none" (nur das Zeichen) oder "stock:<name>" (Avens Zuordnung). */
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
  const site = await upsertSite(company.id, {
    name,
    address: body?.address,
    note: body?.note,
    icon: body?.icon,
    color: body?.color,
    ...(imageUrl !== undefined ? { imageUrl } : {}),
  });
  await linkSite(company.id, { name, address: body?.address });
  // Adresse erkannt oder importiert: Aven holt das Außenbild gleich (Google), sonst passt es nach Branche.
  if (!site.imageUrl && site.imageUrl !== "") await autoImageNow(company.id, name, site.address);
  const fresh = (await listSites(company.id)).find((x) => x.slug === site.slug) || site;
  return NextResponse.json({ site: { ...fresh, imageUrl: shownImage(fresh), imageOff: fresh.imageUrl === "" || undefined } });
}

export const POST = logged("objekt", runPost, (b) => `Objekt gespeichert${von(b.name, (b.site as Record<string, unknown>)?.name)}`);
