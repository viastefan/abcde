import { NextResponse } from "next/server";
import { recordActivity, refOf } from "@/lib/ai-activity";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyOfUser, leadsCompany } from "@/lib/company";
import { kiModes, noteWish, openWishes, setKiMode, takeWish } from "@/lib/ki-freigabe";
import { contextFromUser, runTool } from "@/lib/mcp/tools";
import { currentUser } from "@/lib/session";

/** Was die eigene KI eintragen möchte (lib/ki-freigabe): ansehen, freigeben, verwerfen. Dazu die Einstellung „sofort" oder „erst freigeben". */
async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  if (!company) return { error: NextResponse.json({ wishes: [], own: "sofort", company: "sofort", lead: false }) };
  return { me, company, lead: leadsCompany(me, company) };
}
async function state(companyId: string, email: string, lead: boolean) {
  const [modes, wishes] = await Promise.all([kiModes(companyId, email), openWishes(companyId, email)]);
  return { own: modes.own, company: modes.company, lead, wishes: wishes.map((w) => ({ id: w.id, title: w.title, lines: w.lines, client: w.client, clientKey: w.clientKey, createdAt: w.createdAt })) };
}

export async function GET() {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  return NextResponse.json(await state(ctx.company.id, ctx.me.email, ctx.lead));
}

export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company, lead } = ctx;
  const body = await req.json().catch(() => ({}));
  if (body.action === "mode") {
    const mode = body.mode === "freigabe" ? "freigabe" : body.mode === "sofort" ? "sofort" : null;
    if (!mode) return NextResponse.json({ error: "Wähle „sofort“ oder „erst freigeben“." }, { status: 400 });
    if (body.scope === "company" && !lead) return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    await setKiMode(company.id, body.scope === "company" ? null : me.email, mode);
    await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: me.email, action: "connector.mode", summary: `Einträge über die eigene KI${body.scope === "company" ? " (ganzer Betrieb)" : ""}: ${mode === "freigabe" ? "erst nach Freigabe" : "sofort"}` });
    return NextResponse.json(await state(company.id, me.email, lead));
  }
  const yes = body.action === "ja";
  if (!yes && body.action !== "nein") return NextResponse.json({ error: "Unbekannte Aktion." }, { status: 400 });
  const wish = await takeWish(company.id, me.email, String(body.id || ""), yes ? "eingetragen" : "verworfen");
  if (!wish) return NextResponse.json({ error: "Das ist schon erledigt." }, { status: 409 });
  if (!yes) return NextResponse.json({ ...(await state(company.id, me.email, lead)), message: "Verworfen." });
  // Erst jetzt, mit den Rechten der Person, die freigibt.
  const tool = await contextFromUser(me, company);
  tool.client = { key: wish.clientKey as never, name: wish.client };
  tool.viaLabel = ` (${wish.client}, freigegeben)`;
  const result = await runTool(tool, wish.tool, wish.args);
  await noteWish(wish, result.ok, result.summary);
  const ref = result.ok ? refOf(result.data) : undefined;
  await recordActivity({ companyId: company.id, kind: "aktion", clientKey: wish.clientKey as never, client: wish.client, tokenId: wish.tokenId, actorEmail: me.email, actorName: me.name, tool: wish.tool, title: result.summary, ...(ref ? { ref: { ...ref, name: (await findUser(ref.email).catch(() => null))?.name } } : {}), status: result.ok ? "abgeschlossen" : "fehler" }).catch(() => undefined);
  await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: result.targetEmail || me.email, action: "mcp.freigegeben", summary: result.summary }).catch(() => undefined);
  if (!result.ok) return NextResponse.json({ error: result.summary, ...(await state(company.id, me.email, lead)) }, { status: 400 });
  return NextResponse.json({ ...(await state(company.id, me.email, lead)), message: result.summary });
}
