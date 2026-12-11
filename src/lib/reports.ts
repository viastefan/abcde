import { randomUUID } from "crypto";
import { listJson, putJson } from "./store";
import type { ClientReport } from "./types";

/**
 * Kunden-Berichte (11.12.2026): Ablage + Versand-Protokoll je Firma.
 * Der Bericht selbst wird als Dokument (Dokumente-Bereich, Sichtbarkeit
 * „clients") abgelegt — der Auftraggeber sieht ihn im Kunden-Login.
 */
export const reportPath = (companyId: string, id: string) =>
  `tmax/reports/${companyId}/${id}.json`;
export const reportPrefix = (companyId: string) => `tmax/reports/${companyId}/`;

export async function listReports(companyId: string): Promise<ClientReport[]> {
  const all = await listJson<ClientReport>(reportPrefix(companyId));
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveReport(report: ClientReport): Promise<ClientReport> {
  await putJson(reportPath(report.companyId, report.id), report);
  return report;
}

export function newReportId(): string {
  return randomUUID();
}
