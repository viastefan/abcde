import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyOfUser, saveCompanyAutomations } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { tarifIdOf } from "@/lib/tarif";
import { companyAutomations, type AutomationSettings } from "@/lib/types";

const LABELS: Record<Exclude<keyof AutomationSettings, "sickMode">, string> = {
  shiftReminder: "Schicht-Erinnerungen",
  weeklyReport: "Freitags-Wochenberichte",
  invoiceReminder: "Rechnungs-Erinnerungen",
  correctionAutoCheck: "KI-Prüfung der Nachträge",
  weekPlan: "Wochenplan von selbst",
};

/**
 * Automationen der eigenen Firma (Masterplan Phase E / Masterprompt 9.5).
 * GET: jeder in der Firma darf den Stand sehen. PUT: nur der Admin ändert
 * Schalter — jede Änderung landet im Verlauf.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(user.email);
  const company = me ? await companyOfUser(me) : null;
  if (!company) return NextResponse.json({ error: "Du gehörst noch zu keiner Firma." }, { status: 400 });
  return NextResponse.json({
    automations: companyAutomations(company),
    isAdmin: user.role === "lead" && company.ownerEmail === user.email.toLowerCase(),
  });
}

export async function PUT(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (user.role !== "lead") {
    return NextResponse.json({ error: "Automationen stellt der Admin ein." }, { status: 403 });
  }
  const me = await findUser(user.email);
  const company = me ? await companyOfUser(me) : null;
  if (!company || company.ownerEmail !== user.email.toLowerCase()) {
    return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
  }
  const body = await req.json().catch(() => ({}));
  const next = companyAutomations(company);
  const changed: string[] = [];
  const tarif = tarifIdOf(company);
  if (["aus", "vorschlag", "auto"].includes(body.sickMode) && body.sickMode !== next.sickMode) {
    if (body.sickMode === "auto" && tarif !== "ultra") return NextResponse.json({ error: "Selbst umplanen kann Aven in Ultra.", upgrade: "ultra" }, { status: 402 });
    if (body.sickMode === "vorschlag" && tarif === "free") return NextResponse.json({ error: "Ersatz schlägt Aven ab Plus vor.", upgrade: "team" }, { status: 402 });
    next.sickMode = body.sickMode;
    changed.push(`Bei Krankheit: ${body.sickMode === "auto" ? "automatisch umplanen" : body.sickMode === "vorschlag" ? "Ersatz vorschlagen" : "nichts tun"}`);
  }
  if (body.weekPlan === true && tarif !== "ultra") return NextResponse.json({ error: "Den Wochenplan schreibt Aven in Ultra.", upgrade: "ultra" }, { status: 402 });
  (Object.keys(LABELS) as (keyof typeof LABELS)[]).forEach((key) => {
    if (typeof body[key] === "boolean" && body[key] !== next[key]) {
      next[key] = body[key];
      changed.push(`${LABELS[key]} ${body[key] ? "eingeschaltet" : "ausgeschaltet"}`);
    }
  });
  if (!changed.length) return NextResponse.json({ automations: next });
  await saveCompanyAutomations(company, next);
  await recordAudit({
    actorEmail: user.email,
    actorName: user.name,
    targetEmail: user.email,
    action: "automation.update",
    summary: changed.join(" · "),
  });
  return NextResponse.json({ automations: next });
}
