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
import { leadsCompany } from "@/lib/company";
import { cardOf, planTeam } from "@/lib/ai/week-answer";
import { amendWeekPlan, editWeekPlan, weekCard, weekWords } from "@/lib/ai/week-plan";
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
  // Wer die Firma führt, plant: die Inhaberin und eingeladene Admins (AGENTS.md, „Konten, Rollen, Rechte"), nie nur `ownerEmail`.
  const isAdmin = Boolean(company && leadsCompany(me, company));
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
    // Ein Wochenplan aus dem Gespräch kann alt sein (die Karte bleibt im Verlauf stehen): Tage, die schon vorbei sind, werden nie eingetragen.
    const pending = await getDraft(company.id, id);
    if (pending?.order) {
      const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
      for (const s of pending.slots) if (s.date < today) choices[s.id] = null;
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
    // Wochenplan aus dem Gespräch: die Karte kommt mit ihrem neuen Stand zurück.
    return NextResponse.json({ ok: true, created: result.created, skipped: result.skipped, draft: result.draft, ...(result.draft.order ? { show: await cardOf(company, result.draft.id) } : {}) });
  }

  // Wochenplan per Satz (lib/ai/week-plan): eine Zeile von Hand ändern oder mit einem Satz nachbessern. Gerechnet wird neu, eingetragen wird nichts.
  if (action === "edit" || action === "amend") {
    const id = String(body.id || "");
    const names = (d: { siteIds: string[] }) => (company.sites || []).filter((s) => d.siteIds.includes(s.id)).map((s) => s.name);
    if (action === "edit") {
      const email = body.email === null ? null : typeof body.email === "string" && body.email.includes("@") ? body.email.toLowerCase() : undefined;
      const changed = await editWeekPlan(company, id, { key: String(body.key || ""), ...(email !== undefined ? { email } : {}), ...(typeof body.startTime === "string" ? { startTime: body.startTime } : {}), ...(typeof body.endTime === "string" ? { endTime: body.endTime } : {}), ...(body.remove === true ? { removed: true } : {}) }, me.email);
      if ("error" in changed) return NextResponse.json({ error: changed.error }, { status: 400 });
      return NextResponse.json({ ok: true, ...weekWords(changed), show: { kind: "weekplan", plan: weekCard(changed, names(changed)) } });
    }
    const text = typeof body.text === "string" ? body.text.trim().slice(0, 400) : "";
    const { people, sites } = await planTeam(company);
    const changed = text ? await amendWeekPlan(company, id, text, { today: new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date()), people, sites }, me.email) : null;
    if (!changed) return NextResponse.json({ error: "Das habe ich nicht als Änderung am Plan verstanden. Sag zum Beispiel „Dienstag lieber Anna“ oder „ohne Volker“." }, { status: 400 });
    if ("ask" in changed) return NextResponse.json({ error: changed.ask }, { status: 400 });
    if ("error" in changed) return NextResponse.json({ error: changed.error }, { status: 400 });
    return NextResponse.json({ ok: true, ...weekWords(changed.draft), show: { kind: "weekplan", plan: weekCard(changed.draft, names(changed.draft)) } });
  }

  if (action === "discard") {
    await discardDraft(company.id, String(body.id || ""));
    return NextResponse.json({ ok: true, show: await cardOf(company, String(body.id || "")) });
  }

  if (action === "get") {
    const d = await getDraft(company.id, String(body.id || ""));
    return d ? NextResponse.json({ draft: d }) : NextResponse.json({ error: "Entwurf nicht gefunden." }, { status: 404 });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
