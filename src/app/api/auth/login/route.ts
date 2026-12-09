import { NextResponse } from "next/server";
import { createSessionToken, findUser, sessionCookieHeader, verifyPassword } from "@/lib/auth";

export async function POST(req: Request) {
  const { email, password } = await req.json().catch(() => ({}));
  const cleanEmail = String(email || "").trim().toLowerCase();
  const user = await findUser(cleanEmail);
  if (!user || !(await verifyPassword(String(password || ""), user.passwordHash))) {
    return NextResponse.json({ error: "E-Mail oder Passwort stimmt nicht." }, { status: 401 });
  }
  const token = createSessionToken({ id: user.id, email: user.email, name: user.name, role: user.role });
  return NextResponse.json(
    { ok: true },
    { headers: { "Set-Cookie": sessionCookieHeader(token) } },
  );
}
