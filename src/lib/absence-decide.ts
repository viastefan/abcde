import { spanDe } from "@/lib/shift-request";
import { recordAudit } from "./audit";
import { notifyUser } from "./notify";
import { absencePath } from "./planning";
import { removeAbsenceOccurrences } from "./plans";
import { putJson } from "./store";
import { ABSENCE_LABELS, type Absence, type Company, type StoredUser } from "./types";

/** Einen Antrag auf Abwesenheit entscheiden: ein Weg für die App, für Nello und für die eigene KI. Prüfen, ob man darf, tut der Aufrufer. */
export async function decideAbsence(company: Company, me: StoredUser, absence: Absence, decision: "genehmigt" | "abgelehnt"): Promise<Absence> {
  const updated: Absence = {
    ...absence,
    status: decision,
    decidedBy: me.email,
    decidedAt: new Date().toISOString(),
  };
  await putJson(absencePath(company.id, absence.id), updated);
  if (decision === "genehmigt") {
    // Krank: erst Ersatz suchen (lib/autopilot), die Einsätze bleiben stehen, bis
    // sie besetzt sind. Sonst nehmen wir die Putzplan-Einsätze aus dem Plan.
    const { handleSick, listEvents } = await import("./autopilot");
    if (updated.kind === "krank") await handleSick(company, updated).catch(() => null);
    const covered = updated.kind === "krank" && (await listEvents(company.id)).some((e) => e.absenceId === updated.id);
    if (!covered) await removeAbsenceOccurrences(company.id, absence.userEmail, absence.from, absence.to).catch(() => undefined);
  }
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: absence.userEmail,
    action: "absence.decide",
    summary: `Abwesenheit ${decision}: ${ABSENCE_LABELS[absence.kind]} von ${absence.userName} · ${absence.from} bis ${absence.to}`,
  });
  if (absence.userEmail.toLowerCase() !== me.email.toLowerCase()) {
    await notifyUser({
      userEmail: absence.userEmail,
      companyId: company.id,
      kind: "absence.decision",
      title: decision === "genehmigt" ? "Abwesenheit genehmigt" : "Abwesenheit abgelehnt",
      body: `${ABSENCE_LABELS[absence.kind]} · ${spanDe(absence.from, absence.to)} wurde von ${me.name} ${decision}.`,
    });
  }
  return updated;
}
