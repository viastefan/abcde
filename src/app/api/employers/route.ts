import { NextResponse } from "next/server";
import { createSessionToken, findUser, sessionCookieHeader } from "@/lib/auth";
import { chooseEmployer, employersOf } from "@/lib/company";
import { currentUser } from "@/lib/session";

/**
 * Mehrere Arbeitgeber (15.12.2026, lib/employers).
 * GET: alle Arbeitgeber der Person, der gewählte zuerst.
 * POST { id }: diesen Arbeitgeber wählen. Rolle und Rechte kommen danach aus
 * der Mitgliedschaft dort; das Cookie wird mit der neuen Rolle erneuert.
 */
export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  return NextResponse.json({ employers: await employersOf(me) });
}

export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const next = await chooseEmployer(me, String(body.id || ""));
  if (!next) return NextResponse.json({ error: "Bei diesem Arbeitgeber bist du nicht dabei." }, { status: 404 });
  const res = NextResponse.json({ employers: await employersOf(next), role: next.role });
  // Demo-Kennzeichen und Geräte-Sitzung bleiben erhalten (wie beim Profil).
  const token = createSessionToken({ id: next.id, email: next.email, name: next.name, role: next.role, epoch: next.sessionEpoch, demo: session.demo, sid: session.sid });
  res.headers.set("Set-Cookie", sessionCookieHeader(token));
  return res;
}
