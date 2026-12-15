import { NextResponse } from "next/server";
import { redeemAppLogin } from "@/lib/app-login";
import { findUser, saveUser } from "@/lib/auth";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";
import { createDeviceSession } from "@/lib/sessions";

/** Einmal-Code aus der Google-Anmeldung gegen eine Sitzung tauschen (nur App). */
export async function POST(req: Request) {
  if (!(await rateLimitOk(`native:${clientIp(req)}`, 20, 10 * 60_000))) return NextResponse.json({ error: "Zu viele Versuche. Bitte warte ein paar Minuten." }, { status: 429 });
  const b = await req.json().catch(() => ({}));
  const email = await redeemAppLogin(String(b.code || ""), String(b.verifier || ""));
  const user = email ? await findUser(email) : null;
  if (!user) return NextResponse.json({ error: "Die Anmeldung mit Google ist abgelaufen. Bitte noch einmal." }, { status: 401 });
  await saveUser({ ...user, lastLoginAt: new Date().toISOString() });
  const { cookie } = await createDeviceSession(user, req.headers.get("user-agent"));
  return NextResponse.json({ ok: true }, { headers: { "Set-Cookie": cookie } });
}
