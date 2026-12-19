/**
 * KI-Meldungen fürs Dashboard (13.12.2026): was Claude, Codex, Muse & Co.
 * über den Konnektor getan und berichtet haben. Nur der Admin der Firma
 * sieht alle Meldungen. `since` (ISO) liefert nur Neues für den Live-Takt.
 */
import { NextResponse } from "next/server";
import { listActivity } from "@/lib/ai-activity";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { listApiTokens } from "@/lib/connectors";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company || me.role !== "lead" || company.ownerEmail !== me.email.toLowerCase()) {
    return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  }
  const since = new URL(req.url).searchParams.get("since") || "";
  const [items, tokens] = await Promise.all([listActivity(company.id, 60), listApiTokens(company.id)]);
  const active = tokens.filter((t) => !t.revokedAt);
  return NextResponse.json(
    {
      items: since ? items.filter((i) => i.updatedAt > since) : items,
      connections: active.map((t) => ({ id: t.id, label: t.label, client: t.client || null, lastUsedAt: t.lastUsedAt || null })),
      now: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
