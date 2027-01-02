/**
 * Was die eigenen verbundenen KIs dürfen (02.01.2027, `lib/ki-rechte`). Jede Person liest und ändert nur ihre eigenen Schalter;
 * durchgesetzt wird in `api/mcp`. GET: Bereiche und Stand je KI. POST `{ client, group, on }`: einen Bereich für eine KI schalten.
 */
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { KI_CLIENTS, KI_GROUPS, KI_GROUP_TITLES, rightsKey, type KiGroup } from "@/lib/ki-rechte";
import { kiRights, setKiRight } from "@/lib/ki-rechte-store";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  if (!company) return { error: NextResponse.json({ error: "Du gehörst noch zu keiner Firma." }, { status: 403 }) };
  return { me, company };
}

const groups = KI_GROUPS.map((id) => ({ id, title: KI_GROUP_TITLES[id] }));

export async function GET() {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  return NextResponse.json({ groups, rights: await kiRights(ctx.company.id, ctx.me.email) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const body = (await req.json().catch(() => ({}))) as { client?: unknown; group?: unknown; on?: unknown };
  const client = typeof body.client === "string" ? body.client.toLowerCase() : "";
  const group = typeof body.group === "string" ? body.group : "";
  if (!(KI_CLIENTS as readonly string[]).includes(rightsKey(client)) || client === "" || !(KI_GROUPS as readonly string[]).includes(group) || typeof body.on !== "boolean") {
    return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
  }
  const rights = await setKiRight(ctx.company.id, ctx.me.email, client, group as KiGroup, body.on);
  await recordAudit({
    actorEmail: ctx.me.email, actorName: ctx.me.name, targetEmail: ctx.me.email, action: "connector.mode",
    summary: `Verbundene KI (${rightsKey(client)}): „${KI_GROUP_TITLES[group as KiGroup]}" ${body.on ? "erlaubt" : "ausgeschaltet"}.`,
  }).catch(() => undefined);
  return NextResponse.json({ ok: true, groups, rights });
}
