/**
 * KI-Meldungen fürs Dashboard (13.12.2026): was Claude, Codex, Muse & Co.
 * über den Konnektor getan und berichtet haben. Die Leitung sieht alle
 * Meldungen, alle anderen nur, was die eigene KI getan hat. `since` (ISO) liefert nur Neues für den Live-Takt.
 */
import { NextResponse } from "next/server";
import { clientOf, listActivity } from "@/lib/ai-activity";
import { findUser } from "@/lib/auth";
import { companyOfUser, leadsCompany } from "@/lib/company";
import { listApiTokens } from "@/lib/connectors";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company || me.memberRole === "client") return NextResponse.json({ error: "Du gehörst noch zu keiner Firma." }, { status: 403 });
  const lead = leadsCompany(me, company), mine = me.email.toLowerCase();
  const since = new URL(req.url).searchParams.get("since") || "";
  const [all, tokens] = await Promise.all([listActivity(company.id, lead ? 60 : 200), listApiTokens(company.id)]);
  const items = lead ? all : all.filter((i) => i.actorEmail.toLowerCase() === mine);
  const active = tokens.filter((t) => !t.revokedAt && (lead || t.userEmail.toLowerCase() === mine));
  return NextResponse.json(
    {
      items: since ? items.filter((i) => i.updatedAt > since) : items,
      connections: active.map((t) => ({ id: t.id, label: t.label, client: t.client || null, key: clientOf(t.client, t.label).key, mine: t.userEmail.toLowerCase() === mine, lastUsedAt: t.lastUsedAt || null })),
      now: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
