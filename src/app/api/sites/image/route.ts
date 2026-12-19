import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf } from "@/lib/company";
import { storePhoto } from "@/lib/photos";
import { fetchImageAsDataUrl, streetViewDataUrl } from "@/lib/remoteImage";
import { getSite, upsertSite } from "@/lib/sites";
import { currentUser } from "@/lib/session";

/**
 * Objektbild setzen (Stefan, 14.12.2026): eigenes Foto, Link oder
 * passendes Bild zur Adresse. mode:
 *  upload  → { dataUrl }       Foto vom Gerät (schon verkleinert)
 *  link    → { url }           Bild von einer Webadresse übernehmen
 *  street  → { address }       Straßenansicht zur Objekt-Adresse
 *  remove  →                   Bild entfernen, Symbol steht wieder
 */
const ERR: Record<string, string> = {
  url: "Diese Adresse lässt sich nicht öffnen. Bitte einen https-Link direkt zum Bild einfügen.",
  fetch: "Unter dem Link kam kein Bild zurück.",
  type: "Der Link zeigt nicht direkt auf ein Bild (JPG, PNG, WebP).",
  size: "Das Bild ist größer als 2 MB.",
};

export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me || me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const company = await adminCompanyOf(me);
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 404 });
  const body = (await req.json().catch(() => null)) as
    | { name?: string; mode?: string; dataUrl?: string; url?: string; address?: string }
    | null;
  const name = String(body?.name || "").trim().slice(0, 120);
  if (!name) return NextResponse.json({ error: "Objekt fehlt." }, { status: 400 });
  const known = (company.sites || []).some((s) => s.name.trim().toLowerCase() === name.toLowerCase()) || (await getSite(company.id, name));
  if (!known) return NextResponse.json({ error: "Objekt nicht gefunden." }, { status: 404 });

  const dir = `tmax/sites/${company.id}`;
  let dataUrl: string | null = null;
  switch (body?.mode) {
    case "remove": {
      const site = await upsertSite(company.id, { name, imageUrl: "" });
      return NextResponse.json({ imageUrl: site.imageUrl || null });
    }
    case "upload":
      dataUrl = typeof body.dataUrl === "string" ? body.dataUrl : null;
      break;
    case "link": {
      const got = await fetchImageAsDataUrl(String(body.url || "").slice(0, 2000));
      if ("error" in got) return NextResponse.json({ error: ERR[got.error] }, { status: 422 });
      dataUrl = got.dataUrl;
      break;
    }
    case "street": {
      const addr = String(body.address || "").slice(0, 300);
      dataUrl = await streetViewDataUrl(addr);
      if (!dataUrl)
        return NextResponse.json(
          { error: addr ? "Zu dieser Adresse gibt es kein Straßenbild. Lade am besten ein eigenes Foto hoch." : "Ohne Adresse lässt sich kein Bild finden." },
          { status: 404 },
        );
      break;
    }
    default:
      return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
  }
  const url = dataUrl ? await storePhoto(dir, dataUrl) : undefined;
  if (!url) return NextResponse.json({ error: "Das Bild ließ sich nicht speichern (JPG, PNG oder WebP bis 2 MB)." }, { status: 422 });
  const site = await upsertSite(company.id, { name, imageUrl: url });
  return NextResponse.json({ imageUrl: site.imageUrl });
}
