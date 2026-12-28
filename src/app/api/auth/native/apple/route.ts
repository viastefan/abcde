import { NextResponse } from "next/server";
import { appleAppUser } from "@/lib/apple-app";
import { patchUser } from "@/lib/auth";
import { appleAppConfig } from "@/lib/oauth";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";
import { createDeviceSession } from "@/lib/sessions";

/** „Mit Apple anmelden“ aus der iPhone-App gegen eine Sitzung tauschen. */
export async function POST(req: Request) {
  if (!(await rateLimitOk(`native:${clientIp(req)}`, 20, 10 * 60_000))) return NextResponse.json({ error: "Zu viele Versuche. Bitte warte ein paar Minuten." }, { status: 429 });
  if (!appleAppConfig()) return NextResponse.json({ error: "Die Anmeldung mit Apple wird gerade eingerichtet. Nimm kurz den Code per E-Mail." }, { status: 503 });
  const b = await req.json().catch(() => ({}));
  const user = await appleAppUser({ idToken: String(b.idToken || ""), code: String(b.code || ""), nonce: String(b.nonce || ""), name: String(b.name || "") });
  if (!user) return NextResponse.json({ error: "Die Anmeldung mit Apple hat nicht geklappt. Nimm kurz den Code per E-Mail." }, { status: 401 });
  await patchUser(user.email, (u) => ({ ...u, lastLoginAt: new Date().toISOString() }));
  const { cookie } = await createDeviceSession(user, req.headers.get("user-agent"));
  return NextResponse.json({ ok: true }, { headers: { "Set-Cookie": cookie } });
}
