import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyOfUser } from "@/lib/company";
import { selfOnly } from "@/lib/self-view";
import { currentUser } from "@/lib/session";
import { dropPolicy, dropStaff, getFirm, markSofort, remindStaff, savePolicy, saveNumber, saveStaff, StaffError, staffFor, staffPerson } from "@/lib/staff";
import { ClaimError, claimReport, getClaim, listClaims, saveClaim, setClaimState } from "@/lib/insurance-claims";

/**
 * Versicherung und Lohndaten (27.12.2026). GET: eigene Angaben, für die Leitung dazu, wem noch etwas fehlt, und die Versicherungen
 * der Firma; ?email= öffnet eine Person (nur Leitung, wird protokolliert). POST: speichern, erinnern, vermerken. Regeln: lib/staff.ts.
 * Schaden melden (02.01.2027, nur Leitung): GET ?claims=1 die Vorgänge, ?claim=<id> einer mit fertiger Meldung; POST `claim` legt an
 * oder ändert, `claimState` setzt den Stand. Die App verschickt nichts an die Versicherung (lib/insurance-claims.ts).
 */
const no = (error: string, status: number) => NextResponse.json({ error }, { status });
const NONE = { headers: { "Cache-Control": "no-store" } };

async function who() {
  const session = await currentUser(), me = session ? await findUser(session.email) : null;
  if (!me) return { error: no("Bitte melde dich neu an.", 401) };
  if (me.memberRole === "client") return { error: no("Das gibt es nur für das Team.", 403) };
  const company = await companyOfUser(me);
  if (!company) return { error: no("Du bist noch in keiner Firma.", 400) };
  return { me, company, lead: Boolean(await adminCompanyOf(me)), demo: Boolean(session!.demo || company.demo) };
}

export async function GET(req: Request) {
  const w = await who();
  if (w.error) return w.error;
  const q = new URL(req.url).searchParams, email = q.get("email");
  try {
    if (q.get("claims") === "1" || q.get("claim")) {
      if (!w.lead || selfOnly(req)) return no("Das darf nur die Leitung.", 403);
      if (q.get("claims") === "1") return NextResponse.json({ claims: await listClaims(w.company.id) }, NONE);
      const claim = await getClaim(w.company.id, q.get("claim") || "");
      if (!claim) return no("Diesen Vorgang gibt es nicht mehr.", 404);
      return NextResponse.json({ claim, report: claimReport(w.company, claim, await getFirm(w.company.id)) }, NONE);
    }
    // Mitarbeitersicht (`?mine=1`): nur die eigenen Angaben, keine Liste des Teams, keine Versicherungen der Firma.
    if (!email) return NextResponse.json(await staffFor(w.company, w.me, w.lead && !selfOnly(req), w.demo), NONE);
    if (!w.lead) return no("Das darf nur die Leitung.", 403);
    return NextResponse.json({ person: await staffPerson(w.company, w.me, email) }, NONE);
  } catch (e) {
    if (e instanceof StaffError || e instanceof ClaimError) return no(e.message, e.status);
    throw e;
  }
}

export async function POST(req: Request) {
  const w = await who();
  if (w.error) return w.error;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>, s = (v: unknown) => (typeof v === "string" ? v : "");
  const action = s(b.action), email = s(b.email);
  try {
    let sent: number | undefined;
    if (action === "save" && !email) await saveStaff(w.company, w.me, b);
    else if (!w.lead) return no("Das darf nur die Leitung.", 403);
    else if (action === "save") await saveStaff(w.company, w.me, b, email);
    else if (action === "sofort") await markSofort(w.company, w.me, email, b.on === true);
    else if (action === "remind") sent = await remindStaff(w.company, w.me, email || undefined);
    else if (action === "drop") await dropStaff(w.company, w.me, email);
    else if (action === "number") await saveNumber(w.company, w.me, b.number);
    else if (action === "policy") await savePolicy(w.company, w.me, b);
    else if (action === "policyDrop") await dropPolicy(w.company, w.me, s(b.id));
    else if (action === "claim" || action === "claimState") {
      const claim = action === "claim" ? await saveClaim(w.company, w.me, b) : await setClaimState(w.company, w.me, b);
      return NextResponse.json({ claim, report: claimReport(w.company, claim, await getFirm(w.company.id)), claims: await listClaims(w.company.id) }, NONE);
    }
    else return no("Das hat nicht geklappt. Bitte aktualisiere die App.", 400);
    return NextResponse.json({ ...(await staffFor(w.company, w.me, w.lead && !selfOnly(req), w.demo)), ...(sent === undefined ? {} : { sent }) }, NONE);
  } catch (e) {
    if (e instanceof StaffError || e instanceof ClaimError) return no(e.message, e.status);
    throw e;
  }
}
