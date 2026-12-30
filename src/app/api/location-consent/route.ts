import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import {
  getConsent,
  listConsents,
  saveConsent,
  type LocationConsent,
} from "@/lib/location-consent";
import { notifyUser } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import type { StoredUser } from "@/lib/types";

/**
 * Standort-Freigabe (Admin-Genehmigung für Live-Standort):
 * GET  — eigener Stand + (als Admin) alle Mitglieder mit Stand.
 * POST — action "request": Mitarbeiter fragt für sich an (Admin wird
 *        benachrichtigt) oder Admin fragt für ein Mitglied an
 *        (Mitglied wird informiert).
 *        action "decide" (nur Admin): genehmigen/ablehnen → Mitglied
 *        wird benachrichtigt.
 *        action "revoke" (nur Admin): Freigabe zurücknehmen.
 * Live-Standort läuft erst mit status "approved" + eigenem Opt-in.
 */

async function base() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  return { me, company, isAdmin: session.role === "lead" };
}

/** Admin-Empfänger einer Firma: Inhaber + alle Mitglieder mit Lead-Rolle. */
async function adminEmails(companyId: string, ownerEmail: string, members: StoredUser[]): Promise<string[]> {
  const set = new Set<string>([ownerEmail.toLowerCase()]);
  for (const m of members) {
    if (m.role === "lead") set.add(m.email.toLowerCase());
  }
  return [...set];
}

export async function GET() {
  const b = await base();
  if ("error" in b) return b.error;
  const { me, company, isAdmin } = b;
  if (!company) {
    // Solo: eigener Admin — Freigabe entfällt, nur das Opt-in zählt.
    return NextResponse.json({ solo: true, own: null, members: [] });
  }
  const own = await getConsent(company.id, me.email);
  let members: (LocationConsent & { name: string })[] = [];
  if (isAdmin) {
    const users = await companyMembers(company.id);
    const consents = await listConsents(company.id);
    const byEmail = new Map(consents.map((c) => [c.email.toLowerCase(), c]));
    members = users
      .filter((u) => u.email.toLowerCase() !== me.email.toLowerCase())
      .map((u) => ({
        ...(byEmail.get(u.email.toLowerCase()) || {
          companyId: company.id,
          email: u.email.toLowerCase(),
          status: "none" as const,
          updatedAt: new Date(0).toISOString(),
        }),
        name: u.name,
      }));
  }
  return NextResponse.json({ solo: false, own, members, isAdmin });
}

export async function POST(req: Request) {
  const b = await base();
  if ("error" in b) return b.error;
  const { me, company, isAdmin } = b;
  if (!company) {
    return NextResponse.json({ error: "Ohne Firma keine Freigabe nötig — du bist dein eigener Admin." }, { status: 400 });
  }
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const members = await companyMembers(company.id);

  if (action === "request") {
    const targetEmail = typeof body.email === "string" ? body.email.toLowerCase() : me.email.toLowerCase();
    const byAdmin = targetEmail !== me.email.toLowerCase();
    // Stefan, 30.12.2026, 14:21: Den Live-Standort schaltet niemand für andere an, auch die Leitung nicht.
    // Er ist eine Ausnahme, um die die Person selbst bittet; die Leitung bestätigt.
    if (byAdmin) {
      return NextResponse.json({ error: "Den Live-Standort kann nur die Person selbst anfragen. Du bestätigst dann." }, { status: 403 });
    }
    const target = members.find((m) => m.email.toLowerCase() === targetEmail);
    if (!target) return NextResponse.json({ error: "Mitglied nicht gefunden." }, { status: 404 });
    const current = await getConsent(company.id, targetEmail);
    if (current.status === "approved") {
      return NextResponse.json({ ok: true, consent: current, note: "Bereits freigegeben." });
    }
    const consent = await saveConsent({
      ...current,
      status: "pending",
      requestedBy: me.email.toLowerCase(),
      requestedByRole: byAdmin ? "admin" : "worker",
      requestedAt: new Date().toISOString(),
      decidedBy: undefined,
      decidedAt: undefined,
    });
    if (byAdmin) {
      // Mitglied informieren: Der Admin fragt an — entschieden wird vom
      // Admin, das eigene Opt-in bleibt zusätzlich in Mitarbeiter-Hand.
      await notifyUser({
        userEmail: targetEmail,
        companyId: company.id,
        kind: "location.request",
        title: "Standort-Freigabe angefragt",
        body: `${me.name} möchte den Live-Standort für deine Schichten aktivieren. Dein Admin entscheidet über die Freigabe — geteilt wird nur, wenn du zusätzlich dein Opt-in einschaltest.`,
      }).catch(() => undefined);
    } else {
      // Admin(s) direkt benachrichtigen (App-Center + Push, wenn aktiv).
      const admins = await adminEmails(company.id, company.ownerEmail, members);
      for (const admin of admins) {
        if (admin === me.email.toLowerCase()) continue;
        await notifyUser({
          userEmail: admin,
          companyId: company.id,
          kind: "location.request",
          title: "Standort-Freigabe angefragt",
          body: `${me.name} bittet als Ausnahme um den Live-Standort während der Schicht. Tippe, um zu bestätigen oder abzulehnen.`,
        }).catch(() => undefined);
      }
    }
    return NextResponse.json({ ok: true, consent });
  }

  if (action === "decide" || action === "revoke") {
    if (!isAdmin) return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    const targetEmail = typeof body.email === "string" ? body.email.toLowerCase() : "";
    const target = members.find((m) => m.email.toLowerCase() === targetEmail);
    if (!target) return NextResponse.json({ error: "Mitglied nicht gefunden." }, { status: 404 });
    const current = await getConsent(company.id, targetEmail);
    const approve = action === "decide" && body.approve === true;
    // Freigeben geht nur auf eine Bitte der Person hin, nie von der Leitung aus.
    if (approve && current.status !== "approved" && !(current.status === "pending" && current.requestedByRole === "worker")) {
      return NextResponse.json({ error: "Dafür muss die Person zuerst in ihrer App darum bitten." }, { status: 409 });
    }
    const consent = await saveConsent({
      ...current,
      status: action === "revoke" ? "none" : approve ? "approved" : "declined",
      decidedBy: me.email.toLowerCase(),
      decidedAt: new Date().toISOString(),
    });
    await notifyUser({
      userEmail: targetEmail,
      companyId: company.id,
      kind: "location.decision",
      title:
        action === "revoke"
          ? "Standort-Freigabe zurückgenommen"
          : approve
            ? "Standort freigegeben"
            : "Standort nicht freigegeben",
      body:
        action === "revoke"
          ? "Dein Admin hat die Freigabe für den Live-Standort zurückgenommen — es wird nichts mehr geteilt."
          : approve
            ? "Dein Admin hat den Live-Standort freigegeben. Geteilt wird nur während deiner Schicht und nur, wenn dein Opt-in eingeschaltet ist."
            : "Dein Admin hat die Standort-Freigabe abgelehnt — es wird kein Live-Standort geteilt.",
    }).catch(() => undefined);
    return NextResponse.json({ ok: true, consent });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
