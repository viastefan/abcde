import { NextResponse } from "next/server";
import { anstellungVon, inviteAnstellung } from "@/lib/anstellung";
import { recordAudit } from "@/lib/audit";
import { createSessionToken, findUser, sessionCookieHeader } from "@/lib/auth";
import { companyById } from "@/lib/company";
import { inviteHasCode } from "@/lib/invite-code";
import { acceptInvite, inviteByToken } from "@/lib/invites";
import { notifyUser } from "@/lib/notify";
import { oauthEnabled } from "@/lib/oauth";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";
import { currentUser } from "@/lib/session";
import { inviteStatus } from "@/lib/types";

/**
 * Einladungslink-Endpunkt:
 *   GET  — öffentliche Vorschau (Firma, Einladender, Rolle, Zustand),
 *          damit die Landing-Seite „Du wurdest eingeladen von …"
 *          zeigen kann, bevor ein Konto existiert.
 *   POST — Beitritt anwenden (nur eingeloggt): Firma + Rolle des
 *          Links werden gesetzt.
 */

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const invite = await inviteByToken(token);
  const status = inviteStatus(invite);
  if (!invite || status === "notfound") {
    return NextResponse.json({ status: "notfound" }, { status: 404 });
  }
  const company = await companyById(invite.companyId);
  if (!company) return NextResponse.json({ status: "notfound" }, { status: 404 });

  // Eingeloggt? Dann weiß die Landing-Seite, ob der Beitritt schon gilt.
  let viewer: { loggedIn: boolean; alreadyMember: boolean; isOwner: boolean; email?: string } = {
    loggedIn: false,
    alreadyMember: false,
    isOwner: false,
  };
  const session = await currentUser();
  if (session) {
    const me = await findUser(session.email);
    viewer = {
      loggedIn: true,
      alreadyMember: Boolean(me && me.companyId === company.id && (me.memberRole || "worker") === invite.role),
      isOwner: company.ownerEmail === session.email.toLowerCase(),
      email: session.email.toLowerCase(),
    };
  }

  return NextResponse.json({
    status,
    role: invite.role,
    invitedEmail: invite.invitedEmail || undefined,
    companyName: company.name,
    inviterName: invite.createdByName,
    expiresAt: invite.expiresAt,
    // Steht in der Einladungs-Mail ein Code? Dann zeigt die Seite gleich das Code-Feld (der Code selbst bleibt geheim).
    hasCode: status === "ok" && !session ? await inviteHasCode(invite) : false,
    oauth: { google: oauthEnabled("google"), apple: oauthEnabled("apple") },
    viewer,
    // Die eigenen Angaben zur Anstellung sieht nur, wer mit der eingeladenen Adresse angemeldet ist.
    ...(session && invite.invitedEmail === session.email.toLowerCase() ? { anstellung: await inviteAnstellung(token) } : {}),
  });
}

export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (!(await rateLimitOk(`invite-accept:${clientIp(req)}`, 20, 10 * 60 * 1000))) {
    return NextResponse.json({ error: "Zu viele Versuche. Bitte kurz warten." }, { status: 429 });
  }
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });

  // Herkunft des Beitritts (Lead-Messung) — der Client schickt sie mit,
  // acceptInvite bereinigt sie und hält sie am Beitritt fest.
  const body = await req.json().catch(() => ({}));
  const result = await acceptInvite(me, token, body?.source);
  if (!result.ok) {
    const messages = {
      notfound: "Dieser Einladungslink ist unbekannt.",
      expired: "Dieser Einladungslink ist abgelaufen.",
      revoked: "Dieser Einladungslink wurde widerrufen.",
      "own-company": "Das ist deine eigene Firma — du brauchst keine Einladung.",
      "wrong-account": "Diese Einladung gilt für eine andere E-Mail-Adresse. Melde dich mit der Adresse an, an die sie ging.",
      used: "Diese Admin-Einladung wurde schon eingelöst.",
      "owns-other": "Du führst schon eine eigene Firma und kannst nicht zusätzlich Admin einer anderen werden.",
      removed: "Dein Zugang zu dieser Firma wurde beendet. Bitte deine Leitung um eine neue Einladung an deine E-Mail-Adresse.",
    } as const;
    const code = result.reason === "own-company" || result.reason === "owns-other" ? 400 : result.reason === "wrong-account" || result.reason === "removed" ? 403 : result.reason === "notfound" ? 404 : 410;
    return NextResponse.json({ error: messages[result.reason] }, { status: code });
  }

  const { company, invite, alreadyMember, memberRole } = result;
  await anstellungVon(company.id, session.email).catch(() => null);
  if (!alreadyMember) {
    await recordAudit({
      actorEmail: session.email,
      actorName: session.name,
      targetEmail: company.ownerEmail,
      action: "company.join-link",
      summary: `${session.name} ist „${company.name}" per Einladungslink beigetreten (${invite.role === "client" ? "Client" : invite.role === "admin" ? "Admin" : "Mitarbeiter"}).`,
    });
    await notifyUser({
      userEmail: company.ownerEmail,
      companyId: company.id,
      kind: "invite",
      title: "Neues Mitglied in deiner Firma",
      body: `${session.name} ist „${company.name}" per Einladungslink beigetreten (${invite.role === "client" ? "als Auftraggeber" : invite.role === "admin" ? "als Admin" : "als Mitarbeiter"}).`,
    });
  }
  const res = NextResponse.json({
    company: { id: company.id, name: company.name },
    memberRole,
    alreadyMember,
  });
  // Beitritt kann die Rolle geändert haben (Inhaber → Mitglied):
  // Session mit der frischen Rolle neu ausstellen.
  const fresh = await findUser(session.email);
  if (fresh && fresh.role !== session.role) {
    // Die Geräte-Sitzung bleibt dieselbe, sonst ließe sich dieses Gerät nicht mehr einzeln abmelden.
    const token = createSessionToken({ id: fresh.id, email: fresh.email, name: fresh.name, role: fresh.role, epoch: fresh.sessionEpoch || 0, demo: session.demo, sid: session.sid });
    res.headers.set("Set-Cookie", sessionCookieHeader(token));
  }
  return res;
}
