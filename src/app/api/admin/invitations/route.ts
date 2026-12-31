/**
 * Offene Einladungen mit allen Einzelheiten (Stefan, 16.12.2026, 0:43 Uhr): wer, in welcher
 * Rolle, worüber, von wem, wann zuerst und zuletzt, ob die Mail raus ist und bis wann es gilt.
 *   GET            — Liste für die Team-Seite
 *   GET ?email=…   — eine Person samt Verlauf (aus dem Protokoll)
 * Nur für die Leitung der eigenen Firma. Was nicht festgehalten ist, fehlt in der Antwort.
 */
import { NextResponse } from "next/server";
import { listAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers } from "@/lib/company";
import { listCompanyInvites } from "@/lib/invites";
import { currentUser } from "@/lib/session";
import { inviteStatus, warDa, type InviteRole } from "@/lib/types";

export const dynamic = "force-dynamic";

type Step = { at: string; kind: "created" | "resent"; by: string; mailSent: boolean };
export type Invitation = {
  email: string;
  name?: string;
  role: InviteRole;
  /** konto = Zugang angelegt, Anmeldung mit Code; link = Einladungslink per Mail. */
  via: "konto" | "link";
  by?: string;
  createdAt: string;
  lastSentAt?: string;
  mailSent?: boolean;
  expiresAt?: string;
  state: "offen" | "abgelaufen";
  token?: string;
  /** Objekt, in dem die Einladung verschickt wurde. */
  site?: string;
  phone?: string;
  startDate?: string;
  weeklyHours?: number;
  steps?: Step[];
};

const CREATED = new Set(["member.create", "company.invite-mail"]);
const RESENT = new Set(["member.inviteResent", "company.invite-resend"]);

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (user.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const me = await findUser(user.email);
  const company = me ? await adminCompanyOf(me) : null;
  if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });

  const [members, invites] = await Promise.all([companyMembers(company.id), listCompanyInvites(company.id)]);
  const out = new Map<string, Invitation>();
  const known = new Set(members.map((m) => m.email.toLowerCase()));
  for (const m of members) {
    if (warDa(m)) continue;
    out.set(m.email.toLowerCase(), {
      email: m.email,
      name: m.name,
      role: m.memberRole || "worker",
      via: "konto",
      createdAt: m.createdAt,
      lastSentAt: m.invitedAt,
      state: "offen",
      site: m.invitedSite,
      phone: m.phone,
      startDate: m.startDate,
      weeklyHours: m.weeklyHours,
    });
  }
  // Neueste zuerst: je Adresse zählt nur die letzte Einladung.
  const seen = new Set<string>();
  for (const i of invites) {
    const mail = i.invitedEmail;
    if (!mail || seen.has(mail)) continue;
    seen.add(mail);
    const status = inviteStatus(i);
    if (known.has(mail) || status === "revoked" || i.usedBy.some((u) => u.email === mail)) continue;
    out.set(mail, {
      email: mail,
      role: i.role,
      via: "link",
      by: i.createdByName,
      createdAt: i.createdAt,
      lastSentAt: i.lastSentAt,
      mailSent: i.mailSent,
      expiresAt: i.expiresAt,
      state: status === "expired" ? "abgelaufen" : "offen",
      token: i.token,
      site: i.site,
    });
  }

  const wanted = (new URL(req.url).searchParams.get("email") || "").trim().toLowerCase();
  if (!wanted) {
    const list = [...out.values()].sort((a, b) => (b.lastSentAt || b.createdAt).localeCompare(a.lastSentAt || a.createdAt));
    return NextResponse.json({ invitations: list });
  }
  const one = out.get(wanted);
  if (!one) return NextResponse.json({ error: "Keine offene Einladung für diese Person." }, { status: 404 });
  const log = await listAudit({ companyId: company.id, emails: [company.ownerEmail, ...known] }, Number.MAX_SAFE_INTEGER);
  const steps: Step[] = log
    .filter((e) => e.targetEmail?.toLowerCase() === wanted && (CREATED.has(e.action) || RESENT.has(e.action)))
    .map((e) => ({
      at: e.at,
      kind: CREATED.has(e.action) ? ("created" as const) : ("resent" as const),
      by: e.actorName,
      mailSent: !/nicht verschickt|ausstehend/.test(e.summary),
    }))
    .sort((a, b) => a.at.localeCompare(b.at));
  const last = steps[steps.length - 1];
  return NextResponse.json({
    invitation: {
      ...one,
      by: one.by || steps[0]?.by,
      mailSent: one.mailSent ?? last?.mailSent,
      steps,
    } satisfies Invitation,
  });
}
