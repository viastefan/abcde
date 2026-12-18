import { NextResponse } from "next/server";
import { readSessionToken, SESSION_COOKIE } from "@/lib/auth";
import { cookies } from "next/headers";
import { currentUser } from "@/lib/session";
import {
  listDeviceSessions,
  revokeDeviceSession,
  revokeOtherSessions,
} from "@/lib/sessions";

/**
 * Geräte & Sitzungen (Einstellungen): eigene Sitzungen ansehen und
 * einzelne Geräte abmelden. Widerruf löscht den Sitzungs-Datensatz —
 * das Token des Geräts ist ab dem nächsten Request ungültig.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const jar = await cookies();
  const token = readSessionToken(jar.get(SESSION_COOKIE)?.value);
  const sessions = await listDeviceSessions(user.email);
  return NextResponse.json({
    sessions: sessions.map((s) => ({
      sid: s.sid,
      device: s.device,
      createdAt: s.createdAt,
      lastSeenAt: s.lastSeenAt,
      current: token?.sid === s.sid,
    })),
    hasLegacySession: !token?.sid,
  });
}

export async function DELETE(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (body.others) {
    const jar = await cookies();
    const token = readSessionToken(jar.get(SESSION_COOKIE)?.value);
    await revokeOtherSessions(user.email, token?.sid);
    return NextResponse.json({ ok: true });
  }
  const sid = String(body.sid || "");
  if (!sid) return NextResponse.json({ error: "Sitzung fehlt." }, { status: 400 });
  await revokeDeviceSession(user.email, sid);
  return NextResponse.json({ ok: true });
}
