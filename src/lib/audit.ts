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
    | "schedule.update"
    | "schedule.delete"
    | "contract.create"
    | "task.create"
    | "task.delete"
    | "task.issue"
    | "company.create"
    | "company.join"
    | "company.leave"
    | "company.member-remove"
    | "company.cancel"
    | "company.cancel-undo"
    | "company.workdays"
    | "absence.create"
    | "absence.decide"
    | "absence.vacationDays"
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
    | "document.delete"
    | "profile.update"
    | "account.delete"
    | "mcp.call"
    | "connector.token.create"
    | "connector.token.revoke"
    | "connector.byok.set"
    | "connector.byok.delete"
    | "export.tax"
    | "expense.create"
    | "expense.update"
    | "expense.delete"
    // Paket ki (13.12.2026): KI-Planung, Plan-Verteilung, Notizen
    | "ai.plan.confirm"
    | "plan.release"
    | "plan.release.respond"
    | "plan.release.decide"
    | "note.create"
    | "note.edit"
    | "note.delete"
    | "note.hide"
    | "note.resolve";
  summary: string;
};

const prefix = "tmax/audit/";

export async function recordAudit(entry: Omit<AuditEntry, "id" | "at">): Promise<void> {
  const full: AuditEntry = { ...entry, id: randomUUID(), at: new Date().toISOString() };
  // Zeitstempel im Pfad → die Liste kommt grob chronologisch aus dem Speicher.
  await putJson(`${prefix}${full.at}-${full.id}.json`, full);
}

export async function listAudit(limit = 60): Promise<AuditEntry[]> {
  const entries = await listJson<AuditEntry>(prefix);
  entries.sort((a, b) => b.at.localeCompare(a.at));
  return entries.slice(0, limit);
}
