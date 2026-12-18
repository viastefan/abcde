import { NextResponse } from "next/server";
import { listAudit, recordAudit } from "@/lib/audit";
import { findUser, saveUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers, companyOfUser, mergeCompany } from "@/lib/company";
import { locationApproved } from "@/lib/location-consent";
import {
  effectiveVisibility,
  isLocationVisibility,
  visibilitySentence,
  type LocationVisibility,
} from "@/lib/location-visibility";
import { currentUser } from "@/lib/session";

/**
 * Standort-Sichtbarkeit (Team-Paket, 13.12.2026):
 *   GET   — eigene Wahl, was gerade gilt (als offener Satz), Live-Schalter,
 *           Freigabe-Stand, Firmen-Voreinstellung, die letzten eigenen
 *           Änderungen; Admins zusätzlich die gewählte Stufe je Mitglied
 *           (nur zur Info — ändern kann sie nur die Person selbst).
 *   POST  — { visibility } ändert NUR die eigene Wahl (protokolliert);
 *           { companyDefault } setzt als Admin die Voreinstellung für
 *           Mitglieder ohne eigene Wahl (überschreibt nie eine Wahl).
 */

const LABEL: Record<LocationVisibility, string> = {
  team: "Mein Team",
  admin: "Nur mein Admin",
  none: "Niemand",
};

export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  const solo = !company;
  const visibility = effectiveVisibility(me.locationVisibility, company?.defaultLocationVisibility);
  const approved = await locationApproved(company?.id ?? null, me.email);
  const optIn = Boolean(me.liveLocationOptIn);
  const ownCompany = await adminCompanyOf(me);
  const isAdmin = session.role === "lead" && Boolean(ownCompany) && ownCompany?.id === company?.id;

  const mine = (await listAudit({ companyId: company?.id ?? "", emails: [me.email] }, 400))
    .filter((e) => e.action === "location.visibility" && e.targetEmail?.toLowerCase() === me.email.toLowerCase())
    .slice(0, 5)
    .map((e) => ({ at: e.at, summary: e.summary }));

  let members: { name: string; email: string; visibility: LocationVisibility; chosen: boolean }[] = [];
  if (isAdmin && company) {
    const users = await companyMembers(company.id);
    members = users
      .filter((u) => (u.memberRole || "worker") !== "client" && u.email.toLowerCase() !== me.email.toLowerCase())
      .map((u) => ({
        name: u.name,
        email: u.email,
        visibility: effectiveVisibility(u.locationVisibility, company.defaultLocationVisibility),
        chosen: isLocationVisibility(u.locationVisibility),
      }));
  }

  return NextResponse.json({
    solo,
    visibility,
    chosen: isLocationVisibility(me.locationVisibility),
    optIn,
    approved,
    sentence: visibilitySentence({ visibility, optIn, approved, solo }),
    companyDefault: company ? effectiveVisibility(undefined, company.defaultLocationVisibility) : null,
    isAdmin,
    history: mine,
    members,
  });
}

export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const body = await req.json().catch(() => ({}));

  if (body.companyDefault !== undefined) {
    if (session.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    const company = await adminCompanyOf(me);
    if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
    if (!isLocationVisibility(body.companyDefault)) {
      return NextResponse.json({ error: "Unbekannte Stufe." }, { status: 400 });
    }
    await mergeCompany(company, { ...company, defaultLocationVisibility: body.companyDefault });
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: me.email,
      action: "location.default",
      summary: `Voreinstellung Standort für neue Mitglieder: „${LABEL[body.companyDefault as LocationVisibility]}". Eigene Wahlen bleiben unverändert.`,
    });
    return NextResponse.json({ ok: true, companyDefault: body.companyDefault });
  }

  if (!isLocationVisibility(body.visibility)) {
    return NextResponse.json({ error: "Unbekannte Stufe." }, { status: 400 });
  }
  const company = await companyOfUser(me);
  const before = effectiveVisibility(me.locationVisibility, company?.defaultLocationVisibility);
  me.locationVisibility = body.visibility;
  me.locationVisibilityAt = new Date().toISOString();
  await saveUser(me);
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "location.visibility",
    summary: `Standort sichtbar für: „${LABEL[body.visibility as LocationVisibility]}" (vorher „${LABEL[before]}").`,
  });
  const approved = await locationApproved(company?.id ?? null, me.email);
  return NextResponse.json({
    ok: true,
    visibility: me.locationVisibility,
    sentence: visibilitySentence({ visibility: body.visibility as LocationVisibility, optIn: Boolean(me.liveLocationOptIn), approved, solo: !company }),
  });
}
