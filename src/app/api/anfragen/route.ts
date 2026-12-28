import { NextResponse } from "next/server";
import { antworten, erledigt, listeAnfragen } from "@/lib/anfragen";
import { currentUser } from "@/lib/session";
import { istTeam } from "@/lib/team";

/** Anfragen und Support fürs Stundello-Team (Seite /anfragen). GET Liste, POST { id, text } antwortet, POST { id, fertig } hakt ab. */
async function sperre() {
  const user = await currentUser();
  if (!user || user.demo) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  return istTeam(user.email) ? null : NextResponse.json({ error: "Kein Zugriff." }, { status: 403 });
}

export async function GET() {
  const nein = await sperre();
  return nein || NextResponse.json({ anfragen: await listeAnfragen() });
}

export async function POST(req: Request) {
  const nein = await sperre();
  if (nein) return nein;
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Diese Anfrage gibt es nicht." }, { status: 404 });
  if (typeof body.fertig === "boolean") return NextResponse.json({ ok: await erledigt(id, body.fertig) });
  const text = String(body.text || "").replace(/\r/g, "").replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").trim().slice(0, 4000);
  if (text.length < 10) return NextResponse.json({ error: "Schreib noch einen Satz dazu." }, { status: 400 });
  const r = await antworten(id, text);
  return r.ok ? NextResponse.json(r) : NextResponse.json({ error: "Diese Anfrage gibt es nicht." }, { status: 404 });
}
