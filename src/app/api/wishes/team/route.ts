import { NextResponse } from "next/server";
import { companyById } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { alleWuensche, istTeam, wunschStand } from "@/lib/wuensche";

/** Wunschliste fürs Stundello-Team (Adressen aus SCHIFTA_LEADS_TO): alles sehen und den Stand umstellen. */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (!istTeam(user.email)) return NextResponse.json({ error: "Kein Zugriff." }, { status: 403 });
  const alle = (await alleWuensche()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 400);
  const namen = new Map<string, string>();
  for (const id of new Set(alle.map((w) => w.companyId))) namen.set(id, (await companyById(id))?.name || "Ohne Firma");
  return NextResponse.json({ wuensche: alle.map((w) => ({ ...w, firma: namen.get(w.companyId) })) });
}

export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (!istTeam(user.email)) return NextResponse.json({ error: "Kein Zugriff." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const ziel = (["angenommen", "in_arbeit", "live", "abgelehnt"] as const).find((z) => z === body.ziel);
  const satz = String(body.satz || "").trim().slice(0, 400);
  if (!ziel) return NextResponse.json({ error: "Unbekannter Stand." }, { status: 400 });
  if (ziel === "abgelehnt" && satz.length < 10) return NextResponse.json({ error: "Schreib kurz dazu, warum es nicht geht." }, { status: 400 });
  const wish = (await alleWuensche()).find((w) => w.id === body.id);
  if (!wish) return NextResponse.json({ error: "Diesen Wunsch gibt es nicht." }, { status: 404 });
  return NextResponse.json({ ok: await wunschStand(wish, ziel, satz || undefined) });
}
