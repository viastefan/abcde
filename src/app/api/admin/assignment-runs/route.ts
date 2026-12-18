import { logged } from "@/lib/logged";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { autoApplyRun, createRun, decideProposal, listRuns } from "@/lib/assignment";
import { companyOfOwner , adminCompanyOf } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { hatAutoEinteilung } from "@/lib/tarif";

/**
 * Auto-Einteilung (Integrationsplan Phase 3): Läufe erzeugen
 * (Vorschläge — nichts wird direkt gebucht) und Vorschläge
 * entscheiden. Krank-Re-Solve läuft über denselben Weg
 * (trigger "absence" entsteht in der Abwesenheits-Route).
 */
async function adminCompany() {
  const session = await currentUser();
  if (!session) return { error: "Bitte melde dich neu an.", status: 401 } as const;
  const me = await findUser(session.email);
  if (!me || me.role !== "lead") return { error: "Das darf nur die Leitung.", status: 403 } as const;
  const company = await adminCompanyOf(me);
  if (!company) return { error: "Du bist noch in keiner Firma.", status: 404 } as const;
  return { me, company } as const;
}

export async function GET() {
  const ctx = await adminCompany();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  return NextResponse.json({ runs: await listRuns(ctx.company.id) });
}

async function runPost(req: Request) {
  const ctx = await adminCompany();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  // Auto-Einteilung ist Ultra-exklusiv (Stefan, 11.12.2026, 20:27 Uhr):
  // Läufe erzeugen/entscheiden geht nur im Ultra-Plan — sonst ehrlicher
  // Upgrade-Hinweis statt stiller Funktion.
  if (!hatAutoEinteilung(ctx.company)) {
    return NextResponse.json(
      {
        error: "Die Auto-Einteilung ist Teil von Stundello Ultra.",
        upgrade: true,
        tarif: "ultra",
      },
      { status: 403 },
    );
  }
  const body = await req.json().catch(() => ({}));

  if (body.action === "auto") {
    // Vollautomatisch (Ultra-Spezifikation): Lauf erzeugen UND jeden
    // Vorschlag mit dem besten Kandidaten direkt buchen — der Admin
    // erstellt nichts selbst, er wird nur informiert.
    const from = String(body.from || "");
    const to = String(body.to || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
      return NextResponse.json({ error: "Zeitraum fehlt." }, { status: 400 });
    }
    const run = await createRun({
      company: ctx.company,
      from,
      to,
      trigger: "manual",
      createdBy: ctx.me.email,
    });
    const applied = await autoApplyRun({
      company: ctx.company,
      runId: run.id,
      decidedBy: ctx.me.email,
    });
    return NextResponse.json({
      run: applied?.run || run,
      booked: applied?.booked ?? 0,
      open: applied?.open ?? run.proposals.length,
    });
  }
  if (body.action === "decide") {
    const run = await decideProposal({
      company: ctx.company,
      runId: String(body.runId || ""),
      proposalId: String(body.proposalId || ""),
      decision: body.decision,
      chosenEmail: typeof body.chosenEmail === "string" ? body.chosenEmail : undefined,
      decidedBy: ctx.me.email,
    });
    if (!run) return NextResponse.json({ error: "Lauf nicht gefunden." }, { status: 404 });
    return NextResponse.json({ run });
  }

  const from = String(body.from || "");
  const to = String(body.to || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
    return NextResponse.json({ error: "Bitte einen gültigen Zeitraum angeben." }, { status: 400 });
  }
  const run = await createRun({
    company: ctx.company,
    from,
    to,
    trigger: "manual",
    createdBy: ctx.me.email,
  });
  return NextResponse.json({ run });
}

export const POST = logged("plan", runPost, (b) => (b.action === "auto" ? "Woche automatisch geplant" : b.action === "decide" ? "Vorschlag für einen Einsatz entschieden" : "Vorschläge für die Woche erstellt"));
