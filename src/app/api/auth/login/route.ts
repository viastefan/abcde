import { NextResponse } from "next/server";
import { createSessionToken, findUser, sessionCookieHeader, verifyPassword } from "@/lib/auth";
import { clientIp, rateLimit } from "@/lib/ratelimit";

export async function POST(req: Request) {
  const { email, password } = await req.json().catch(() => ({}));
  const cleanEmail = String(email || "").trim().toLowerCase();
  // Bremse gegen Passwort-Raten: pro IP + Konto gedeckelt.
  if (!rateLimit(`login:${clientIp(req)}:${cleanEmail}`, 12, 10 * 60 * 1000)) {
    return NextResponse.json(
      { error: "Zu viele Versuche. Bitte in ein paar Minuten noch einmal versuchen." },
      { status: 429 },
    );
  }
  const cleanPassword = String(password || "").slice(0, 200);
  const user = cleanEmail ? await findUser(cleanEmail) : null;
  if (!user || !(await verifyPassword(cleanPassword, user.passwordHash))) {
    return NextResponse.json({ error: "E-Mail oder Passwort stimmt nicht." }, { status: 401 });
  }
  const token = createSessionToken({ id: user.id, email: user.email, name: user.name, role: user.role });
  return NextResponse.json(
    { ok: true },
    { headers: { "Set-Cookie": sessionCookieHeader(token) } },
  );
}
