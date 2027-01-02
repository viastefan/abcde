/**
 * Einladungslinks: teilbare Links mit Token (`/einladung/<token>`).
 *
 * Ergänzt den kurzen Einladungs-Code und die E-Mail-Einladung: Wer den
 * Link öffnet, landet direkt bei der richtigen Firma und bekommt beim
 * Beitritt automatisch die Rolle des Links (Mitarbeiter oder Client).
 * Der Beitritt funktioniert per E-Mail-Konto genauso wie über die
 * Social-Logins (Google/Apple) — die Einladung wird nach der Anmeldung
 * angewendet (siehe OAuth-Callback und AuthForm).
 *
 * Sicherheit: Token mit 192 Bit Zufall, Ablauf nach 14 Tagen,
 * Widerruf jederzeit durch den Admin, jeder Beitritt wird festgehalten.
 */
import { announceJoin } from "./join-news";
import { randomBytes, randomUUID } from "crypto";
import { findUser, saveUser } from "./auth";
import { companyById, markRemoved, mergeCompany, prepareJoin, wasRemoved } from "./company";
import { setSiteLead } from "./site-leads";
import { viewAs } from "./employers";
import { sanitizeSource } from "./source";
import { getJson, listJson, putJson } from "./store";
import { inviteStatus, type Company, type CompanyInvite, type InviteRole, type Source, type StoredUser } from "./types";

const invitePath = (token: string) => `tmax/invites/${token}.json`;
const invitePrefix = "tmax/invites/";
const companyPath = (id: string) => `tmax/companies/${id}.json`;

/** Gültigkeit eines frischen Links in Tagen. */
export const INVITE_TTL_DAYS = 14;
/** Admin-Einladungen laufen kürzer ab (mehr Rechte, kürzeres Fenster). */
export const ADMIN_INVITE_TTL_DAYS = 7;

const TOKEN_RE = /^[A-Za-z0-9_-]{16,80}$/;

export function isInviteToken(value: unknown): value is string {
  return typeof value === "string" && TOKEN_RE.test(value);
}

/** Neuen Einladungslink für eine Firma anlegen (nur Admin-Aktionen rufen das auf). */
export async function createInvite(
  company: Company,
  role: InviteRole,
  admin: { email: string; name: string },
  invitedEmail?: string,
  site?: string,
): Promise<CompanyInvite> {
  // Admin-Zugang nie über einen offenen Team-Link: immer an eine E-Mail gebunden.
  if (role === "admin" && !invitedEmail) throw new Error("Admin-Einladung braucht eine E-Mail.");
  const token = randomBytes(24).toString("base64url");
  const now = new Date();
  const invite: CompanyInvite = {
    id: randomUUID(),
    companyId: company.id,
    token,
    role,
    createdBy: admin.email.toLowerCase(),
    createdByName: admin.name,
    createdAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + (role === "admin" ? ADMIN_INVITE_TTL_DAYS : INVITE_TTL_DAYS) * 24 * 60 * 60 * 1000).toISOString(),
    ...(invitedEmail ? { invitedEmail: invitedEmail.trim().toLowerCase() } : {}),
    ...(site ? { site } : {}),
    usedBy: [],
  };
  await putJson(invitePath(token), invite);
  return invite;
}

/**
 * Offene Einladungen eines Kontos: gültig (nicht abgelaufen/widerrufen),
 * an genau diese E-Mail gerichtet und von ihr noch nicht genutzt. So
 * kann die App die Einladung direkt anbieten — ohne Umweg über die Mail
 * oder das Abtippen eines Codes. Neueste zuerst, je Firma nur eine.
 */
export async function pendingInvitesFor(
  email: string,
): Promise<{ token: string; companyName: string; inviterName: string; role: InviteRole }[]> {
  const clean = email.trim().toLowerCase();
  const all = await listJson<CompanyInvite>(invitePrefix);
  const mine = all
    .filter(
      (i) =>
        i.invitedEmail === clean &&
        inviteStatus(i) === "ok" &&
        !i.usedBy.some((u) => u.email === clean),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const out: { token: string; companyName: string; inviterName: string; role: InviteRole }[] = [];
  const seen = new Set<string>();
  for (const i of mine) {
    if (seen.has(i.companyId)) continue;
    seen.add(i.companyId);
    const company = await companyById(i.companyId);
    if (!company || company.ownerEmail === clean) continue;
    out.push({ token: i.token, companyName: company.name, inviterName: i.createdByName, role: i.role });
  }
  return out;
}

export async function inviteByToken(token: string): Promise<CompanyInvite | null> {
  if (!isInviteToken(token)) return null;
  return getJson<CompanyInvite>(invitePath(token));
}

/** Alle Links einer Firma (neueste zuerst) — für die Admin-Ansicht. */
export async function listCompanyInvites(companyId: string): Promise<CompanyInvite[]> {
  const all = await listJson<CompanyInvite>(invitePrefix);
  return all
    .filter((i) => i.companyId === companyId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Einladung erneut senden (Team-Paket): Laufzeit beginnt von vorn —
 *  ein abgelaufener Link wird wieder gültig, ein widerrufener nie. */
export async function renewInvite(invite: CompanyInvite): Promise<CompanyInvite> {
  const updated: CompanyInvite = {
    ...invite,
    // Admin-Einladungen behalten ihr kürzeres Fenster.
    expiresAt: new Date(Date.now() + (invite.role === "admin" ? ADMIN_INVITE_TTL_DAYS : INVITE_TTL_DAYS) * 24 * 60 * 60 * 1000).toISOString(),
  };
  await putJson(invitePath(invite.token), updated);
  return updated;
}

/** Versand-Stand festhalten (ehrlich: nur true, wenn die Mail wirklich raus ist). */
export async function markInviteSent(token: string, mailSent: boolean): Promise<void> {
  const invite = await inviteByToken(token);
  if (!invite) return;
  await putJson(invitePath(token), { ...invite, mailSent, lastSentAt: new Date().toISOString() });
}

/** Link widerrufen — ab sofort tritt damit niemand mehr bei. */
export async function revokeInvite(invite: CompanyInvite): Promise<CompanyInvite> {
  const updated: CompanyInvite = { ...invite, revokedAt: new Date().toISOString() };
  await putJson(invitePath(invite.token), updated);
  return updated;
}

/**
 * Eine Adresse, eine gültige Einladung (Konten-Prüfung, 22.12.2026): offene, noch nicht angenommene Links an
 * dieselbe Adresse gelten nicht mehr, sobald die Leitung neu einlädt oder die Person entfernt. Vorher blieb
 * der ältere Link gültig, auch wenn die Leitung „die Einladung“ zurückzog.
 */
export async function revokeOpenInvitesTo(companyId: string, email: string): Promise<number> {
  const mail = email.trim().toLowerCase();
  let n = 0;
  for (const i of await listCompanyInvites(companyId)) {
    if (i.invitedEmail !== mail || inviteStatus(i) !== "ok" || i.usedBy.some((u) => u.email === mail)) continue;
    await revokeInvite(i);
    n++;
  }
  return n;
}

export type AcceptInviteResult =
  | { ok: true; company: Company; invite: CompanyInvite; alreadyMember: boolean; memberRole: InviteRole }
  | { ok: false; reason: "notfound" | "expired" | "revoked" | "own-company" | "wrong-account" | "used" | "owns-other" | "removed" };

/**
 * Einladung anwenden: Nutzer wird Mitglied der Firma des Links, die
 * Rolle kommt aus dem Link (Client-Links verleihen die Client-Rolle).
 * Der Firmen-Inhaber selbst braucht keine Einladung (own-company).
 * Die Herkunft des Beitritts (Lead-Messung) wird — falls mitgegeben —
 * am Beitritt festgehalten und füllt die Konto-Herkunft, solange dort
 * noch keine steht.
 */
export async function acceptInvite(user: StoredUser, token: string, rawSource?: unknown): Promise<AcceptInviteResult> {
  const invite = await inviteByToken(token);
  const status = inviteStatus(invite);
  if (!invite || status === "notfound") return { ok: false, reason: "notfound" };
  if (status !== "ok") return { ok: false, reason: status };
  const company = await companyById(invite.companyId);
  if (!company) return { ok: false, reason: "notfound" };
  if (company.ownerEmail === user.email.toLowerCase()) return { ok: false, reason: "own-company" };

  const source: Source | undefined = sanitizeSource(rawSource);
  let fresh = (await findUser(user.email)) || user;
  const mail = fresh.email.toLowerCase();
  if (invite.role === "admin") {
    // Admin-Zugang: nur die eingeladene Adresse, nur einmal, nie für
    // jemanden mit eigener Firma (deren Admin-Rechte gehörten sonst
    // zwei Firmen). Die Anmeldung per E-Mail-Code beweist die Adresse.
    if (!invite.invitedEmail || invite.invitedEmail.toLowerCase() !== mail) return { ok: false, reason: "wrong-account" };
    if (invite.usedBy.some((u) => u.email !== mail)) return { ok: false, reason: "used" };
  }
  // Ging die Einladung an genau diese Adresse? Nur dann hat die Leitung die Person (und ihre Rolle) gemeint.
  const personal = Boolean(invite.invitedEmail) && invite.invitedEmail!.toLowerCase() === mail;
  // Von der Leitung entfernt: offene Links öffnen die Tür nicht wieder, nur eine neue Einladung an die Adresse.
  if (wasRemoved(company, mail) && !personal) return { ok: false, reason: "removed" };
  // Schon Mitglied, gewählt oder als weiterer Arbeitgeber?
  const before = viewAs(fresh, company.id);
  const keepRole = Boolean(before) && !personal;
  const alreadyMember = Boolean(before) && (keepRole || (before!.memberRole || "worker") === invite.role);
  fresh = await prepareJoin(fresh, company.id);
  if (!keepRole) {
    fresh.memberRole = invite.role;
    // Rollen-Modell wie beim Code-Beitritt: Mitglied einer fremden Firma
    // ohne eigene Firma wird auf „solo" zurückgestuft (die Rolle in der
    // Firma trägt memberRole). Admin-Mitwirkende bekommen „lead": Das
    // Konto verwaltet dann dieselbe Firma wie der Inhaber (adminCompanyOf).
    if (invite.role === "admin") fresh.role = "lead";
    else fresh.role = "solo";
  }
  // Wer schon dabei ist, behält bei einem offenen Link seine Rolle: ein Team-Link stuft keine Admins zurück
  // und macht aus keinem Auftraggeber eine Mitarbeiterin.
  const memberRole: InviteRole = keepRole ? before!.memberRole || "worker" : invite.role;
  if (source && !fresh.source) fresh.source = source;
  await saveUser(fresh);
  if (personal && wasRemoved(company, mail)) await markRemoved(company, mail, false);

  // Client-Links zusätzlich in der Client-Liste der Firma spiegeln,
  // damit die bestehende Code-/Mail-Logik dieselbe Rolle vergibt.
  if (memberRole === "client" && !(company.clientEmails || []).includes(fresh.email.toLowerCase())) {
    const clientEmails = [...new Set([...(company.clientEmails || []), fresh.email.toLowerCase()])];
    await mergeCompany(company, { ...company, clientEmails });
  }
  // Galt die Einladung einem Objekt, hängt der Auftraggeber jetzt daran (M24). Eine spätere Zuordnung
  // durch die Leitung bleibt: ein schon belegtes Objekt wird nicht überschrieben.
  if (memberRole === "client" && invite.site) {
    const now = (await companyById(company.id)) || company;
    const wanted = invite.site.trim().toLowerCase();
    const site = (now.sites || []).find((s) => s.name.trim().toLowerCase() === wanted);
    if (site && !site.clientEmail) {
      const sites = (now.sites || []).map((s) => (s === site ? { ...s, clientEmail: fresh.email.toLowerCase() } : s));
      await mergeCompany(now, { ...now, sites });
    }
  }

  // Admin-Einladung aus einem Objekt heraus: die neue Leitung steht gleich an diesem Objekt (lib/site-leads).
  // Nur eine Zuordnung; der Admin-Zugang selbst kommt aus der Einladung der Inhaberin.
  if (memberRole === "admin" && personal && invite.site) {
    const now = (await companyById(company.id)) || company;
    const lead = setSiteLead(now, { site: invite.site }, mail, true, { email: mail, memberRole: "admin" });
    if (lead.ok && lead.changed) await mergeCompany(now, { ...now, sites: lead.sites });
  }

  if (!invite.usedBy.some((u) => u.email === fresh.email.toLowerCase())) {
    invite.usedBy = [
      ...invite.usedBy,
      {
        email: fresh.email.toLowerCase(),
        name: fresh.name,
        at: new Date().toISOString(),
        ...(source ? { source } : {}),
      },
    ];
    await putJson(invitePath(invite.token), invite);
  }
  if (!alreadyMember) await announceJoin(company, fresh, { site: invite.site, byName: invite.createdByName, byEmail: invite.createdBy });
  return { ok: true, company, invite, alreadyMember, memberRole };
}
