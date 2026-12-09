import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { createSessionToken, findUser, hashPassword, saveUser, sessionCookieHeader } from "@/lib/auth";
import { sendWelcomeMail } from "@/lib/mail";
import type { StoredUser } from "@/lib/types";

export async function POST(req: Request) {
  const { name, email, password } = await req.json().catch(() => ({}));
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanName = String(name || "").trim();
  if (!cleanName || !cleanEmail.includes("@") || String(password || "").length < 8) {
    return NextResponse.json(
      { error: "Bitte Name, gültige E-Mail und ein Passwort mit mindestens 8 Zeichen angeben." },
      { status: 400 },
    );
  }
  if (await findUser(cleanEmail)) {
    return NextResponse.json({ error: "Für diese E-Mail gibt es schon ein Konto." }, { status: 409 });
  }
  const user: StoredUser = {
    id: randomUUID(),
    name: cleanName,
    email: cleanEmail,
    passwordHash: await hashPassword(String(password)),
    role: "solo",
    createdAt: new Date().toISOString(),
  };
  await saveUser(user);
  void sendWelcomeMail(user.name, user.email);
  const token = createSessionToken({ id: user.id, email: user.email, name: user.name, role: user.role });
  return NextResponse.json(
    { ok: true },
    { headers: { "Set-Cookie": sessionCookieHeader(token) } },
  );
}
