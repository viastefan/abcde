import { appBaseUrl } from "@/lib/appurl";
import { NextResponse } from "next/server";
import { findUser, saveUser } from "@/lib/auth";
import { consumeMagicLink } from "@/lib/magic";
import { createDeviceSession } from "@/lib/sessions";

/**
 * Einmal-Anmelde-Link einlösen: Token prüfen (Hash, Ablauf,
 * Einmal-Nutzung in lib/magic) → Geräte-Sitzung wie beim Code-Login
 * → direkt in die App. Ungültig/abgelaufen → zurück zum Login mit
 * ehrlicher Meldung. Der Link ersetzt KEINE Anmeldung für Fremde:
 * Er wird nur serverseitig für ein bestehendes Konto erzeugt.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const base = appBaseUrl();
  const token = url.searchParams.get("token") || "";
  const email = await consumeMagicLink(token).catch(() => null);
  if (!email) {
    return NextResponse.redirect(`${base}/login?fehler=link-ungueltig`);
  }
  const user = await findUser(email).catch(() => null);
  if (!user) {
    return NextResponse.redirect(`${base}/login?fehler=link-ungueltig`);
  }
  const fresh = { ...user, lastLoginAt: new Date().toISOString() };
  await saveUser(fresh);
  const { cookie } = await createDeviceSession(fresh, req.headers.get("user-agent"));
  const res = NextResponse.redirect(`${base}/app`);
  res.headers.set("Set-Cookie", cookie);
  return res;
}
