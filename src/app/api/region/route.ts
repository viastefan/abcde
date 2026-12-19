import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyOfUser, saveCompanyProfile } from "@/lib/company";
import { holidaysOf } from "@/lib/holidays";
import { cleanRegion, countryName, stateName } from "@/lib/region";
import { regionAt, regionFromHeaders, regionOf } from "@/lib/region-server";
import { currentUser } from "@/lib/session";

/**
 * Land und Bundesland/Kanton. GET: Stand der Firma, ohne Firma ein Vorschlag
 * aus der Verbindung; mit ?lat&lng (nur nach Tipp auf „Standort nutzen") aus
 * dem Standort, der dabei nicht gespeichert wird. PATCH: Leitung legt fest.
 */
export async function GET(req: Request) {
  const session = await currentUser();
  const q = new URL(req.url).searchParams;
  const lat = Number(q.get("lat"));
  const lng = Number(q.get("lng"));
  const here = q.has("lat") && Number.isFinite(lat) && Number.isFinite(lng) ? regionAt(lat, lng) : null;
  const me = session ? await findUser(session.email) : null;
  const company = me ? await companyOfUser(me) : null;
  return NextResponse.json({
    region: company ? regionOf(company) : null,
    chosen: Boolean(company?.region),
    suggestion: here || regionFromHeaders(req.headers),
    ...(/^\d{4}$/.test(q.get("year") || "") ? { holidays: Object.fromEntries(holidaysOf(Number(q.get("year")), regionOf(company))) } : {}),
    canEdit: Boolean(me && company && (await adminCompanyOf(me))?.id === company.id),
  });
}

export async function PATCH(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  const company = me ? await adminCompanyOf(me) : null;
  if (!me || !company) return NextResponse.json({ error: "Das legt die Leitung fest." }, { status: 403 });
  const region = cleanRegion(await req.json().catch(() => null));
  if (!region) return NextResponse.json({ error: "Bitte Land und Region wählen." }, { status: 400 });
  await saveCompanyProfile(company, { region });
  await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: me.email, action: "company.region", summary: `Region: ${stateName(region)}, ${countryName(region.country)}` });
  return NextResponse.json({ region });
}
