/**
 * Beanstandungen: gleiche Ablage wie alles andere, eine Datei je Beanstandung.
 * Regeln stehen an der Schnittstelle (app/api/complaints).
 */
import { listJson } from "./store";
import type { Complaint } from "./types";

export const complaintPath = (companyId: string, id: string) => `tmax/beanstandungen/${companyId}/${id}.json`;
export const complaintPrefix = (companyId: string) => `tmax/beanstandungen/${companyId}/`;

/** Alle Beanstandungen einer Firma: offene zuerst, dann die neuesten. */
export async function listComplaints(companyId: string): Promise<Complaint[]> {
  const all = await listJson<Complaint>(complaintPrefix(companyId));
  const rank = (c: Complaint) => (c.status === "erledigt" ? 1 : 0);
  return all.sort((a, b) => rank(a) - rank(b) || b.createdAt.localeCompare(a.createdAt));
}
