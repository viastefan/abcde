/**
 * „Plan mit KI erstellen" (Stefan, 13.12.2026) — Server-Seite.
 *
 *  GET  — darf diese Person planen (Admin, Tarif Plus/Ultra)? Objekte
 *         ohne festgelegten Plan, Arbeitstage, ob ein Sprachmodell da ist.
 *  POST — action "draft"   : Entwurf rechnen (nichts wird gebucht)
 *         action "confirm" : Entwurf übernehmen → echte Einsätze
 *         action "discard" : Entwurf verwerfen
 *
 * Free bekommt ehrlich 402 mit dem Tarif, der es freischaltet — die
 * Oberfläche führt zum Upgrade statt einen toten Knopf zu zeigen.
 */
import { NextResponse } from "next/server";
import { buildDraft, confirmDraft, discardDraft, getDraft, sitesWithoutPlan } from "@/lib/ai/plan-draft";
import { aiPlanOf } from "@/lib/ai/plan";
import { takeAiCall } from "@/lib/ai/usage";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyFor } from "@/lib/assignment";
import { resolveAiKey } from "@/lib/connectors";
import { recordProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { TARIFE, tarifIdOf } from "@/lib/tarif";

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

async function load() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyFor(me);
  const isAdmin = Boolean(company && me.role === "lead" && company.ownerEmail === me.email.toLowerCase());
  return { me, company, isAdmin };
}

export async function GET() {
  const l = await load();
  if ("error" in l) return l.error;
  const { me, company, isAdmin } = l;
  const tarif = tarifIdOf(company);
  const eligible = tarif !== "free";
  const key = isAdmin ? await resolveAiKey(me.email) : null;
  const open = company && isAdmin ? await sitesWithoutPlan(company) : [];
  return NextResponse.json({
    isAdmin,
    tarif,
    tarifName: TARIFE[tarif].name,
    eligible,
    needs: eligible ? null : { tarif: "team", name: TARIFE.team.name },
    model: Boolean(key),
    // Auftraggeber und Kräfte planen nicht: ihnen sagt die Antwort auch nicht, welche Objekte die Firma sonst noch hat.
    sites: (isAdmin ? company?.sites || [] : []).map((s) => ({ id: s.id, name: s.name })),
    withoutPlan: open.map((s) => ({ id: s.id, name: s.name })),
    workdays: company?.workdays?.length ? company.workdays : [0, 1, 2, 3, 4],
  });
}

export async function POST(req: Request) {
  const l = await load();
  if ("error" in l) return l.error;
  const { me, company, isAdmin } = l;
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  if (!isAdmin) return NextResponse.json({ error: "Planen darf nur ein Admin." }, { status: 403 });
  if (tarifIdOf(company) === "free") {
    return NextResponse.json(
      { error: `Plan mit KI gibt es ab ${TARIFE.team.name}.`, upgrade: "team" },
      { status: 402 },
    );
  }
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  if (action === "draft") {
    const scope = body.scope === "monat" ? "monat" : "woche";
    const start = typeof body.start === "string" && DATE.test(body.start) ? body.start : new Date().toISOString().slice(0, 10);
    const startTime = TIME.test(String(body.startTime || "")) ? String(body.startTime) : "08:00";
    const endTime = TIME.test(String(body.endTime || "")) ? String(body.endTime) : "11:00";
    if (endTime <= startTime) return NextResponse.json({ error: "Das Ende muss nach dem Beginn liegen." }, { status: 400 });
    const valid = new Set((company.sites || []).map((s) => s.id));
    const siteIds = Array.isArray(body.siteIds) ? body.siteIds.map(String).filter((id: string) => valid.has(id)) : [];
    if (Array.isArray(body.siteIds) && body.siteIds.length && !siteIds.length) {
      return NextResponse.json({ error: "Objekt nicht gefunden." }, { status: 404 });
    }
    const weekdays = Array.isArray(body.weekdays)
      ? body.weekdays.map(Number).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6)
      : [];
    // Sprachmodell nur, wenn ein Schlüssel da ist und das Tageskontingent reicht.
    const resolved = await resolveAiKey(me.email);
    const useModel = Boolean(resolved) && (await takeAiCall(company.id, aiPlanOf(company).dailyLimit));
    const draft = await buildDraft({
      company,
      scope,
      start,
      siteIds,
      defaults: { startTime, endTime, weekdays },
      createdBy: me.email,
      aiKey: useModel ? resolved!.key : null,
    });
    return NextResponse.json({ draft, model: Boolean(resolved) });
  }

  if (action === "confirm") {
    const id = String(body.id || "");
    const choices: Record<string, string | null> = {};
    if (body.choices && typeof body.choices === "object") {
      for (const [k, v] of Object.entries(body.choices as Record<string, unknown>)) {
        choices[k] = typeof v === "string" && v.includes("@") ? v : null;
      }
    }
    const result = await confirmDraft({ company, draftId: id, choices, decidedBy: me.email });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
    const summary = `Plan mit KI übernommen: ${result.created} Einsätze (${result.draft.from} bis ${result.draft.to})${result.skipped.length ? `, ${result.skipped.length} übersprungen` : ""}`;
    await recordAudit({
      actorEmail: me.email,
      actorName: `${me.name} (per KI, bestätigt)`,
      targetEmail: me.email,
      action: "ai.plan.confirm",
      summary,
    }).catch(() => undefined);
    await recordProtocol(company.id, {
      kind: "ai.plan.confirm",
      actorEmail: me.email,
      actorName: `${me.name} (per KI, bestätigt)`,
      summary,
      refType: "ai-plan",
      refId: result.draft.id,
    }).catch(() => undefined);
    return NextResponse.json({ ok: true, created: result.created, skipped: result.skipped, draft: result.draft });
  }

  if (action === "discard") {
    await discardDraft(company.id, String(body.id || ""));
    return NextResponse.json({ ok: true });
  }

  if (action === "get") {
    const d = await getDraft(company.id, String(body.id || ""));
    return d ? NextResponse.json({ draft: d }) : NextResponse.json({ error: "Entwurf nicht gefunden." }, { status: 404 });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
