import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { confirmMoves, declineMove, listEvents, sickModeOf, undoEvent } from "@/lib/autopilot";
import { adminCompanyOf, companyById, companyMembers, companyOfUser } from "@/lib/company";
import { berlinDateStr } from "@/lib/planist";
import { currentUser } from "@/lib/session";
import { tarifIdOf } from "@/lib/tarif";
import { companyAutomations } from "@/lib/types";

/** Autopilot bei Ausfall. GET: Stand und Verlauf (Leitung). POST: bestätigen, tauschen, zurücknehmen, „Geht nicht". */
async function who() {
  const session = await currentUser();
  return session ? findUser(session.email) : null;
}

export async function GET() {
  const me = await who();
  const company = me ? await adminCompanyOf(me) : null;
  if (!me || !company) return NextResponse.json({ error: "Nur für die Leitung." }, { status: 403 });
  const today = berlinDateStr(new Date());
  const events = await listEvents(company.id);
  return NextResponse.json({
    mode: sickModeOf(company),
    weekPlan: companyAutomations(company).weekPlan && tarifIdOf(company) === "ultra",
    tarif: tarifIdOf(company),
    canSet: company.ownerEmail === me.email.toLowerCase(),
    today,
    events: events.slice(0, 20),
    people: (await companyMembers(company.id)).filter((m) => m.memberRole !== "client").map((m) => ({ name: m.name, email: m.email.toLowerCase(), avatarUrl: m.avatarUrl })),
  });
}

export async function POST(req: Request) {
  const me = await who();
  if (!me) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  const id = String(b.event || "");
  if (b.action === "cannot") {
    for (const cid of [(await companyOfUser(me))?.id, ...(me.memberships || []).map((m) => m.companyId)]) {
      const company = cid ? await companyById(cid) : null;
      const done = company ? await declineMove(company, me, id, String(b.move || "")) : null;
      if (done) return NextResponse.json({ ok: true, next: done.next ? done.next.split(" ")[0] : null });
    }
    return NextResponse.json({ error: "Dieser Einsatz ist nicht mehr bei dir." }, { status: 404 });
  }
  const company = await adminCompanyOf(me);
  if (!company) return NextResponse.json({ error: "Nur für die Leitung." }, { status: 403 });
  const event =
    b.action === "confirm" ? await confirmMoves(company, id, me, b.move ? String(b.move) : undefined, b.email ? String(b.email) : undefined)
    : b.action === "undo" ? await undoEvent(company, id, me)
    : undefined;
  if (event === undefined) return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
  return event ? NextResponse.json({ event }) : NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
}
