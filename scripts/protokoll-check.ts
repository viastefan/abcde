/**
 * Schichtprotokoll mit Zertifikat an zwei Beispiel-Schichten: baut die PDFs und prüft Grundlegendes. Kein Server, kein Netz.
 * Aufruf: NODE_OPTIONS="--require /tmp/reactglobal.cjs" npx tsx scripts/protokoll-check.ts [Ordner für die PDFs]
 */
import { writeFileSync } from "fs";
import { PDFDocument } from "pdf-lib";
import { buildShiftReport, type ReportContext, type ReportShift } from "../src/lib/shift-check-report";
import { protocolFileName, shiftProtocolPdf } from "../src/lib/shift-protocol";
import type { JobSite, ScheduleEntry } from "../src/lib/types";

let failed = 0;
const is = (name: string, ok: boolean) => { if (!ok) failed += 1; console.log(`${ok ? "ok  " : "FEHLT"} ${name}`); };

const site = { id: "s1", name: "Praxis Sommer", lat: 48.5, lng: 12.1, radiusM: 150 } as JobSite;
const here = { lat: 48.5, lng: 12.1, at: "" };
const away = { lat: 48.52, lng: 12.1, at: "" };
const plan = (date: string) => ({ id: date, userEmail: "s@x.de", date, startTime: "08:00", endTime: "11:00", label: "Praxis Sommer", title: "Einsatz" }) as ScheduleEntry;
const shift = (id: string, date: string, from: string, to: string, more: Partial<ReportShift> = {}) =>
  ({ id, userEmail: "s@x.de", status: "done", label: "Praxis Sommer", startAt: `${date}T${from}:00.000Z`, endAt: `${date}T${to}:00.000Z`, breaks: [], startGeo: here, endGeo: here, createdAt: "", ...more }) as ReportShift;

const good = shift("a", "2026-12-28", "07:00", "10:00", { breaks: [{ startAt: "2026-12-28T08:30:00.000Z", endAt: "2026-12-28T08:45:00.000Z" }] } as Partial<ReportShift>);
const early = shift("b", "2026-12-29", "06:30", "09:20", { earlyReason: "abgeloest", startGeo: away, away: [{ at: "2026-12-29T08:00:00.000Z", distanceM: 900 }] });
const ctx: ReportContext = { sites: [site], plan: ["2026-12-28", "2026-12-29"].map(plan), others: [good, early] };

(async () => {
  const dir = process.argv[2];
  for (const [name, s] of [["passt", good], ["auffaellig", early]] as const) {
    const report = buildShiftReport(s, ctx);
    const pdf = await shiftProtocolPdf({ shift: s, report, person: "Sabine Muster", company: "Glanz & Söhne GmbH", plan: ctx.plan });
    const doc = await PDFDocument.load(pdf);
    is(`${name}: PDF mit ${doc.getPageCount()} Seite(n), ${Math.round(pdf.length / 1024)} KB`, doc.getPageCount() >= 1 && pdf.length > 1500);
    is(`${name}: Titel steht`, (doc.getTitle() || "").startsWith("Schichtprotokoll"));
    if (dir) writeFileSync(`${dir}/protokoll-${name}.pdf`, pdf);
  }
  is("Dateiname ohne Sonderzeichen", protocolFileName({ startAt: "2026-12-28T07:00:00.000Z", label: "Praxis Dr. Sommer" }) === "schichtprotokoll-2026-12-28-praxis-dr-sommer.pdf");
  console.log(failed ? `\n${failed} Fehler` : "\nAlles richtig");
  process.exit(failed ? 1 : 0);
})();
