/**
 * Anstellung an einer Einladung (J1, lib/anstellung). Lohn- und Vertragsinhalt, nie an ein Sprachmodell.
 *   GET  die eingeladene Adresse oder die Leitung der Firma
 *   POST { art, stundenJeWoche, stundenlohn, beginn, befristet, befristetBis, unterlagen[] }  nur die Leitung, vor dem Annehmen
 */
import { NextResponse } from "next/server";
import { cleanAnstellung, inviteAnstellung, saveInviteAnstellung } from "@/lib/anstellung";
import { findUser } from "@/lib/auth";
import { adminCompanyOf } from "@/lib/company";
import { inviteByToken } from "@/lib/invites";
import { recordProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { inviteStatus } from "@/lib/types";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const nichts = () => json({ error: "Dieser Einladungslink ist unbekannt." }, 404);

async function context(token: string) {
  const session = await currentUser();
  if (!session) return { res: json({ error: "Bitte melde dich neu an." }, 401) };
  const [me, invite] = await Promise.all([findUser(session.email), inviteByToken(token)]);
  if (!me || !invite) return { res: nichts() };
  const lead = (await adminCompanyOf(me))?.id === invite.companyId;
  return { me, invite, lead };
}

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const c = await context((await ctx.params).token);
  if (c.res) return c.res;
  if (!c.lead && c.invite.invitedEmail !== c.me.email.toLowerCase()) return nichts();
  return json({ anstellung: await inviteAnstellung(c.invite.token) });
}

export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const c = await context((await ctx.params).token);
  if (c.res) return c.res;
  const { me, invite, lead } = c;
  if (!lead) return nichts();
  if (!invite.invitedEmail) return json({ error: "Angaben zur Anstellung gibt es nur bei einer Einladung an eine E-Mail-Adresse." }, 400);
  if (invite.role !== "worker") return json({ error: "Angaben zur Anstellung gibt es nur für Mitarbeitende." }, 400);
  if (inviteStatus(invite) !== "ok") return json({ error: "Diese Einladung gilt nicht mehr." }, 410);
  if (invite.usedBy.length) return json({ error: "Die Einladung ist schon angenommen. Ändern geht jetzt nur über den Vertrag." }, 409);
  const clean = cleanAnstellung(await req.json().catch(() => ({})), me);
  if (!clean.ok) return json({ error: clean.error }, 400);
  await saveInviteAnstellung(invite.token, clean.value);
  // Ohne Lohn: Protokoll-Texte werden an vielen Stellen angezeigt.
  await recordProtocol(invite.companyId, { kind: "employment.offer", actorEmail: me.email, actorName: me.name, summary: `Angaben zur Anstellung an die Einladung für ${invite.invitedEmail} gehängt`, refType: "employment", refId: invite.invitedEmail }).catch(() => undefined);
  return json({ ok: true, anstellung: clean.value });
}
