import { logged, von } from "@/lib/logged";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyById, companyOfUser } from "@/lib/company";
import { loadOnSite, onSiteNameKey, saveOnSite } from "@/lib/onsite";
import { CLOTHS, MORE_CLOTHS, RHYTHMS, SERVICES, SUPPLY_TEMPLATES } from "@/lib/onsite-data";
import { currentUser } from "@/lib/session";
import { getSite } from "@/lib/sites";
import type { Company } from "@/lib/types";

/**
 * Vor Ort: Reinigungsart, Putzmittel, Tuchfarben je Objekt.
 * GET ?site=<Id oder Name>, das ganze Team liest (Auftraggeber nicht).
 * PUT nur die Leitung.
 */
const low = (s: string) => s.trim().toLowerCase();
async function siteOf(c: Company | null, q: string): Promise<{ id: string; name: string } | null> {
  if (!c || !q.trim()) return null;
  const hit = c.sites?.find((s) => s.id === q || low(s.name) === low(q));
  if (hit) return hit;
  // Am Handy angelegte Objekte stehen nur im Objekt-Verzeichnis (nach Name).
  const rec = await getSite(c.id, q).catch(() => null);
  return rec ? { id: onSiteNameKey(rec.name), name: rec.name } : null;
}

export async function GET(req: Request) {
  const session = await currentUser();
  const me = session ? await findUser(session.email) : null;
  if (!me) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const options = { services: SERVICES, rhythms: RHYTHMS, cloths: CLOTHS, moreCloths: MORE_CLOTHS, supplies: SUPPLY_TEMPLATES };
  const params = new URL(req.url).searchParams;
  if (params.get("options")) return NextResponse.json({ options });
  const q = params.get("site") || "";
  // Mehrere Arbeitgeber: das Objekt gehört zu einem davon.
  const all = (await Promise.all([companyOfUser(me), ...(me.memberships || []).map((m) => companyById(m.companyId))])).filter((c): c is Company => Boolean(c));
  let company: Company | null = null;
  let site: Awaited<ReturnType<typeof siteOf>> = null;
  for (const c of all) if (!site && (site = await siteOf(c, q))) company = c;
  if (!company || !site || (me.memberRole === "client" && company.ownerEmail !== me.email.toLowerCase())) return NextResponse.json({ error: "Objekt nicht gefunden." }, { status: 404 });
  return NextResponse.json({
    site: { id: site.id, name: site.name },
    onsite: await loadOnSite(company, site),
    canEdit: (await adminCompanyOf(me))?.id === company.id,
    options,
  });
}

async function runPut(req: Request) {
  const session = await currentUser();
  const me = session ? await findUser(session.email) : null;
  if (!me) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const company = await adminCompanyOf(me);
  const body = await req.json().catch(() => ({}));
  const site = await siteOf(company, String(body.site || ""));
  if (!company) return NextResponse.json({ error: "Das legt die Leitung fest." }, { status: 403 });
  if (!site) return NextResponse.json({ error: "Objekt nicht gefunden." }, { status: 404 });
  if ("services" in body && !(Array.isArray(body.services) && body.services.length)) return NextResponse.json({ error: "Wähle mindestens eine Reinigungsart." }, { status: 400 });
  return NextResponse.json({ onsite: await saveOnSite(company.id, site.id, body, me.name, await loadOnSite(company, site)) });
}

export const PUT = logged("objekt", runPut, (b) => `Angaben vor Ort geändert${von(b.site)}`);
