import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { createRun, decideProposal, listRuns } from "@/lib/assignment";
import { companyOfOwner } from "@/lib/company";
import { currentUser } from "@/lib/session";

/**
 * Auto-Einteilung (Integrationsplan Phase 3): Läufe erzeugen
 * (Vorschläge — nichts wird direkt gebucht) und Vorschläge
 * entscheiden. Krank-Re-Solve läuft über denselben Weg
 * (trigger "absence" entsteht in der Abwesenheits-Route).
 */
async function adminCompany() {
  const session = await currentUser();
  if (!session) return { error: "Nicht eingeloggt.", status: 401 } as const;
  const me = await findUser(session.email);
  if (!me || me.role !== "lead") return { error: "Nur für Admins.", status: 403 } as const;
  const company = await companyOfOwner(me.email);
  if (!company) return { error: "Keine Firma.", status: 404 } as const;
  return { me, company } as const;
}

export async function GET() {
  const ctx = await adminCompany();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  return NextResponse.json({ runs: await listRuns(ctx.company.id) });
}

export async function POST(req: Request) {
  const ctx = await adminCompany();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const body = await req.json().catch(() => ({}));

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
