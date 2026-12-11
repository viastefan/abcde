import { NextResponse } from "next/server";
import { clearCookieHeader, findUser, saveUser } from "@/lib/auth";
import { currentUser } from "@/lib/session";

/**
 * Abmelden beendet die Session VOLLSTÄNDIG: Cookie wird gelöscht und die
 * Session-Epoche des Kontos serverseitig erhöht — alle vorher ausgestellten
 * Tokens (auch Kopien auf anderen Geräten) verlieren ihre Gültigkeit.
 */
export async function POST() {
  const me = await currentUser();
  if (me && !me.demo) {
    const stored = await findUser(me.email);
    if (stored) {
      stored.sessionEpoch = (stored.sessionEpoch || 0) + 1;
      await saveUser(stored);
    }
  }
  return NextResponse.json({ ok: true }, { headers: { "Set-Cookie": clearCookieHeader() } });
}
