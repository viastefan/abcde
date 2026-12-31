/** Lädt, was die Schicht-Bestätigung braucht (lib/shift-check-report.ts), einmal je Firma. */
import { listComplaints } from "./complaints";
import { listMaterialOrders } from "./materials";
import { listNotes } from "./notes";
import { companyTasks } from "./plans";
import { buildShiftReport, type ReportContext, type ReportShift, type ShiftReport } from "./shift-check-report";
import type { Company } from "./types";

export async function reportSource(company: Company) {
  const [tasks, complaints, materials, notes] = await Promise.all([
    companyTasks(company.id).catch(() => []),
    listComplaints(company.id).catch(() => []),
    listMaterialOrders(company.id).catch(() => []),
    listNotes(company.id).catch(() => []),
  ]);
  return (shift: ReportShift, own: Pick<ReportContext, "plan" | "others">): ShiftReport =>
    buildShiftReport(shift, { sites: company.sites, tasks, complaints, materials, notes, ...own });
}
