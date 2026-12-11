import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { createSessionToken, findUser, saveUser, sessionCookieHeader } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { storePhoto } from "@/lib/photos";
import { currentUser } from "@/lib/session";

/**
 * Profil (Bündel 10, Einstellungen): Name und Foto selbst pflegen.
 * Das Foto läuft über die zentrale Foto-Ablage (lib/photos); nach
 * einer Namensänderung wird die Session mit dem neuen Namen frisch
 * ausgestellt, damit die App ihn sofort zeigt.
 */

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 });
  const company = await companyOfUser(me);
  return NextResponse.json({
    me: {
      name: me.name,
      email: me.email,
      role: me.role,
      memberRole: me.memberRole || "worker",
      avatarUrl: me.avatarUrl,
      loginId: me.loginId,
      liveLocationOptIn: Boolean(me.liveLocationOptIn),
    },
    company: company ? { id: company.id, name: company.name } : null,
  });
}

/** { name?, avatar? (Data-URL) } — leere Werte ändern nichts. */
export async function PATCH(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const changed: string[] = [];

  const name = cleanText(body.name, 80);
  if (name && name !== me.name) {
    me.name = name;
    changed.push("Name");
  }
  if (typeof body.liveLocationOptIn === "boolean" && body.liveLocationOptIn !== Boolean(me.liveLocationOptIn)) {
    me.liveLocationOptIn = body.liveLocationOptIn;
    changed.push("Live-Standort");
  }
  if (body.avatar !== undefined) {
    // Festag-Muster: avatar: null entfernt das Bild (Initialen-Avatar).
    if (body.avatar === null) {
      me.avatarUrl = undefined;
      changed.push("Foto entfernt");
    } else {
      const url = await storePhoto(
        `tmax/users/${encodeURIComponent(me.email.toLowerCase())}/avatar`,
        body.avatar,
      );
      if (!url) {
        return NextResponse.json({ error: "Dieses Bild geht nicht (JPG/PNG/WebP, max. 2 MB)." }, { status: 400 });
      }
      me.avatarUrl = url;
      changed.push("Foto");
    }
  }
  if (!changed.length) return NextResponse.json({ me: { name: me.name, avatarUrl: me.avatarUrl } });
  await saveUser(me);
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "profile.update",
    summary: `Profil geändert: ${changed.join(" + ")}`,
  });
  // Session mit frischem Namen neu ausstellen (Cookie im Response).
  const token = createSessionToken({ id: me.id, email: me.email, name: me.name, role: me.role, epoch: me.sessionEpoch || 0 });
  return NextResponse.json(
    { me: { name: me.name, email: me.email, avatarUrl: me.avatarUrl } },
    { headers: { "Set-Cookie": sessionCookieHeader(token) } },
  );
}
