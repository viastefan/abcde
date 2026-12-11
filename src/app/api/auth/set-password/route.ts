import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { createSessionToken, findUser, hashPassword, saveUser, sessionCookieHeader } from "@/lib/auth";
import { currentUser } from "@/lib/session";

/**
 * Eigenes Passwort vergeben (Pflicht-Schritt nach dem ersten Login mit
 * vorläufigem Passwort): Setzt das eigene Passwort, löscht den
 * vorläufigen Zugang endgültig und stellt eine frische Session aus.
 */
export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Konto nicht gefunden." }, { status: 404 });
  if (!me.mustSetPassword) {
    return NextResponse.json({ error: "Für dein Konto ist keine Passwort-Vergabe offen." }, { status: 400 });
  }
  const body = await req.json().catch(() => ({}));
  const password = String(body.password || "");
  if (password.length < 8 || password.length > 200) {
    return NextResponse.json(
      { error: "Bitte ein Passwort mit mindestens 8 Zeichen vergeben." },
      { status: 400 },
    );
  }
  me.passwordHash = await hashPassword(password);
  // Einmal-Zugang verbraucht: vorläufiges Passwort + Ablauf löschen.
  me.tempPasswordHash = undefined;
  me.tempPasswordExpiresAt = undefined;
  me.mustSetPassword = false;
  await saveUser(me);
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "member.passwordSet",
    summary: `${me.name} hat nach dem vorläufigen Zugang ein eigenes Passwort vergeben.`,
  });
  const token = createSessionToken({ id: me.id, email: me.email, name: me.name, role: me.role, epoch: me.sessionEpoch || 0 });
  return NextResponse.json(
    { ok: true },
    { headers: { "Set-Cookie": sessionCookieHeader(token) } },
  );
}
