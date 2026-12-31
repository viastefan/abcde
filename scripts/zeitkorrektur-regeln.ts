/** Regeln beim Korrigieren einer zurückgeschickten Zeit (lib/time-fix.ts), ohne Server. npx tsx scripts/zeitkorrektur-regeln.ts */
import { applyTimeFix, fixSpan, fixSummary } from "../src/lib/time-fix";
import { buildShiftReport, reportLines } from "../src/lib/shift-check-report";
import { netMs, type Shift } from "../src/lib/types";

let bad = 0, n = 0;
const is = (name: string, ok: boolean, extra: unknown = "") => { n += 1; if (!ok) bad += 1; console.log(`${ok ? "ok    " : "FEHLT "}${name}${extra !== "" ? ` (${String(extra)})` : ""}`); };
const now = new Date("2026-12-30T12:00:00Z");
const base: Shift = {
  id: "a", userEmail: "v@test.local", status: "done", startAt: "2026-12-29T07:00:12.000Z", endAt: "2026-12-29T11:00:40.000Z", label: "Büro",
  breaks: [{ id: "p", startAt: "2026-12-29T09:00:00.000Z", endAt: "2026-12-29T09:30:00.000Z" } as Shift["breaks"][number]],
  drives: [{ id: "d", startAt: "2026-12-29T10:40:00.000Z", endAt: "2026-12-29T10:55:00.000Z" }],
  approval: { status: "zurueck", by: "c@test.local", byName: "Petra", at: "2026-12-29T13:00:00.000Z", comment: "Ende?" }, createdAt: "2026-12-29T07:00:12.000Z",
};
const go = (x: object, s: Shift = base) => applyTimeFix(s, { startAt: base.startAt, endAt: base.endAt, reason: "Ende vergessen", ...x }, now);

const same = go({});
is("unverändert: bestätigt, Pause mit Uhrzeit bleibt", same.ok && !same.fix.changed && same.shift.breaks.length === 1 && same.shift.startAt === base.startAt && !same.shift.approval);
const minute = go({ startAt: "2026-12-29T07:00:00.000Z", endAt: "2026-12-29T11:00:00.000Z" });
is("Sekunden zählen nicht als Änderung", minute.ok && !minute.fix.changed && minute.shift.endAt === base.endAt);
const short = go({ endAt: "2026-12-29T10:30:00.000Z" });
is("Ende früher: Pause bleibt, Fahrt danach fällt weg", short.ok && short.fix.changed && short.shift.breaks.length === 1 && short.shift.drives!.length === 0, short.ok ? netMs(short.shift) / 60000 : "");
const cut = go({ endAt: "2026-12-29T10:50:00.000Z" });
is("Fahrt wird am neuen Ende abgeschnitten", cut.ok && cut.shift.drives![0].endAt === "2026-12-29T10:50:00.000Z");
const pause = go({ breakMinutes: 45 });
is("andere Pause: nur noch die Dauer", pause.ok && pause.shift.breaks.length === 0 && pause.shift.breakMinutesFixed === 45);
const zero = go({ breakMinutes: 0 });
is("ohne Pause", zero.ok && zero.shift.breakMinutesFixed === undefined && zero.shift.breaks.length === 0 && zero.fix.changed);
const late = go({ startAt: "2026-12-29T09:15:00.000Z" });
is("Anfang nach Pausenbeginn: Dauer statt Uhrzeit", late.ok && late.shift.breaks.length === 0 && late.shift.breakMinutesFixed === 30);
is("Original bleibt unberührt", base.approval?.status === "zurueck" && !base.timeFixes && base.breaks.length === 1);
is("alter Stand gemerkt", short.ok && short.shift.timeFixes!.length === 1 && short.fix.endAt === base.endAt && short.fix.breakMinutes === 30 && short.fix.asked === "Ende?");
for (const [name, x, status] of [["ohne Grund", { reason: " " }, 400], ["Ende vor Anfang", { endAt: "2026-12-29T06:00:00Z" }, 400], ["Unsinn als Zeit", { startAt: "morgen" }, 400], ["über 16 Stunden", { startAt: "2026-12-28T10:00:00Z" }, 400], ["in der Zukunft", { startAt: "2026-12-30T11:00:00Z", endAt: "2026-12-30T14:00:00Z" }, 400], ["Pause zu lang", { breakMinutes: 240 }, 400], ["Pause negativ", { breakMinutes: -5 }, 400], ["Pause kein Wert", { breakMinutes: "viel" }, 400]] as [string, object, number][]) {
  const r = go(x); is(`abgelehnt: ${name}`, !r.ok && r.status === status, r.ok ? "" : r.error);
}
is("offene Zeit nicht", !go({}, { ...base, approval: undefined }).ok);
is("freigegebene Zeit nicht", !go({}, { ...base, approval: { ...base.approval!, status: "freigegeben" } }).ok);
is("laufende Schicht nicht", !go({}, { ...base, status: "running", endAt: undefined }).ok);
is("Objekt ändern", (() => { const r = go({ label: "Praxis" }); return r.ok && r.fix.changed && r.fix.label === "Büro" && r.shift.label === "Praxis" && fixSummary(r.fix, r.shift).includes("Objekt vorher Büro, jetzt Praxis"); })());
if (short.ok) {
  is("Satz fürs Protokoll", fixSummary(short.fix, short.shift).includes("vorher 08:00–12:00, 30 min Pause · jetzt 08:00–11:30, 30 min Pause"), fixSummary(short.fix, short.shift));
  const rep = buildShiftReport(short.shift, { plan: [], others: [short.shift] });
  is("Prüfung nennt es, ohne den Grund", !rep.ok && rep.verdict === "ansehen" && rep.texts.de.findings.join().includes("vorher 08:00–12:00 mit 30 min Pause") && !JSON.stringify(rep).includes("vergessen"), rep.texts.de.findings.join(" | "));
  const lines = reportLines(rep);
  is("Zeilen: Auffälliges zuerst, vier Sprachen", lines.de[0].level === "finding" && lines.de[0].area === "zeit" && (["de", "en", "pl", "ru"] as const).every((l) => lines[l].length === rep.items.length), lines.de.map((l) => `${l.area}:${l.text}`).join(" | "));
  is("nach erneutem Zurückschicken gilt der neue Stand", buildShiftReport({ ...short.shift, approval: base.approval }, { plan: [], others: [] }).ok);
}
is("Spanne", fixSpan({ startAt: base.startAt, endAt: base.endAt, breakMinutes: 0 }) === "08:00–12:00");
console.log(bad ? `\n${bad} von ${n} fehlen` : `\nALLE ${n} RICHTIG`);
process.exit(bad ? 1 : 0);
