/**
 * Admin-Audit-Log: Wer hat wann was für wen geändert?
 * Jeder Eintrag ist ein Datensatz im selben Speicher (Adapter in store.ts).
 * Geschrieben wird an den Stellen, an denen Admins für Mitarbeiter
 * anlegen (aktuell /api/admin/assign: Pläne + Verträge). Eingesehen wird
 * das Log nur von Admins (Route /api/admin/audit + Admin-Bereich).
 */
import { randomUUID } from "crypto";
import { listJson, putJson } from "./store";

export type AuditEntry = {
  id: string;
  at: string; // ISO
  actorEmail: string;
  actorName: string;
  targetEmail: string;
  action:
    | "schedule.create"
    | "archive.access"
    | "schedule.update"
    | "schedule.request"
    | "schedule.request.decide"
    | "schedule.delete"
    | "contract.create"
    | "task.create"
    | "task.delete"
    | "task.finish"
    | "task.review"
    | "task.issue"
    | "task.resolve"
    | "task.area"
    | "company.create"
    | "company.region"
    | "time.goodwill"
    | "room.done"
    | "room.sign"
    | "market.change"
    | "chat.announcement"
    | "autopilot.run"
    | "shift.missed"
    | "autopilot.confirm"
    | "autopilot.undo"
    | "company.join"
    | "company.leave"
    | "company.member-remove"
    | "company.owner-transfer"
    | "company.cancel"
    | "company.cancel-undo"
    | "company.workdays"
    | "absence.create"
    | "absence.decide"
    | "absence.vacationDays"
    | "absence.sickNote"
    | "schedule.reassign"
    | "swap.decide"
    | "swap.request"
    | "template.apply"
    | "site.add"
    | "site.update"
    | "site.remove"
    | "time.decide"
    | "automation.update"
    | "company.client-invite"
    | "company.invite-link"
    | "company.invite-revoke"
    | "company.join-link"
    | "company.member-role"
    | "site.client"
    | "site.leads"
    | "inspection.create"
    | "plan.create"
    | "plan.update"
    | "plan.delete"
    | "plan.activate"
    | "plan.pause"
    | "company.tarif"
    | "member.create"
    | "member.inviteResent"
    | "member.accessReset"
    | "member.passwordSet"
    | "material.create"
    | "material.status"
    | "cover.assign"
    | "form.template"
    | "form.submit"
    | "correction.create"
    | "correction.decide"
    | "device.create"
    | "device.update"
    | "device.delete"
    | "document.upload"
    | "document.visibility"
    | "document.delete"
    | "profile.update"
    | "account.delete"
    | "account.ai-consent"
    | "mcp.call"
  | "mcp.wartet" // eigene KI möchte etwas eintragen, wartet auf Freigabe
  | "mcp.freigegeben" // von der Person freigegeben und eingetragen
  | "connector.mode" // Einträge über die eigene KI: sofort oder erst nach Freigabe
    | "connector.token.create"
    | "connector.token.revoke"
    | "connector.byok.set"
    | "connector.byok.delete"
    | "export.tax"
    | "expense.create"
    | "expense.update"
    | "expense.delete"
    | "time.correct"
    | "export.payroll"
    | "import.run"
    | "import.undo"
    | "game.correct"
    | "game.settings"
    | "game.redeem"
    | "game.bonus"
    | "object.file"
    | "payroll.rate"
    // Team-Paket (13.12.2026): Standort-Sichtbarkeit + Einladungen.
    | "location.visibility"
    | "location.default"
    | "company.invite-resend"
    | "company.invite-mail"
    // Paket ki (13.12.2026): KI-Planung, Plan-Verteilung, Notizen
    | "ai.plan.confirm"
    | "plan.release"
    | "plan.release.respond"
    | "plan.release.decide"
    | "note.create"
    | "note.edit"
    | "note.delete"
    | "note.hide"
    | "note.resolve"
    | "staff.save"
    | "staff.view"
    | "staff.sofort"
    | "staff.export"
    | "staff.delete"
    | "staff.firm"
    | "incident.create"
    | "incident.status";
  summary: string;
  /** Firma des Vorgangs (Mandanten-Trennung, Sicherheits-Runde 13.12.2026). */
  companyId?: string;
};

const prefix = "tmax/audit/";

/** Firma des Handelnden ermitteln (für Einträge ohne ausdrückliche Firma). */
async function companyIdOf(email: string): Promise<string | undefined> {
  try {
    const { findUser } = await import("./auth");
    const { companyOfUser } = await import("./company");
    const u = await findUser(email);
    const c = u ? await companyOfUser(u) : null;
    return c?.id;
  } catch {
    return undefined;
  }
}

export async function recordAudit(entry: Omit<AuditEntry, "id" | "at">): Promise<void> {
  const companyId = entry.companyId || (await companyIdOf(entry.actorEmail));
  const full: AuditEntry = {
    ...entry,
    ...(companyId ? { companyId } : {}),
    id: randomUUID(),
    at: new Date().toISOString(),
  };
  // Zeitstempel im Pfad → die Liste kommt grob chronologisch aus dem Speicher.
  await putJson(`${prefix}${full.at}-${full.id}.json`, full);
}

/**
 * Audit-Einträge EINER Firma (Sicherheits-Runde, 13.12.2026): Vorher
 * lieferte die Liste die letzten Einträge ALLER Firmen an jeden Admin —
 * fremde Namen, Adressen und Vorgänge waren sichtbar. Jetzt zählt die
 * Firma des Eintrags; Alt-Einträge ohne Firma nur, wenn Handelnder UND
 * Betroffener zur eigenen Firma gehören.
 */
export async function listAudit(
  scope: { companyId: string; emails: string[] },
  limit = 60,
): Promise<AuditEntry[]> {
  const people = new Set(scope.emails.map((e) => e.toLowerCase()));
  const entries = (await listJson<AuditEntry>(prefix)).filter((e) =>
    e.companyId
      ? e.companyId === scope.companyId
      : people.has(e.actorEmail.toLowerCase()) &&
        (!e.targetEmail || people.has(e.targetEmail.toLowerCase())),
  );
  entries.sort((a, b) => b.at.localeCompare(a.at));
  return entries.slice(0, limit);
}
