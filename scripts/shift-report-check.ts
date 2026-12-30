/**
 * Schicht-Bestätigung und Nellos Antworten an drei Beispiel-Schichten (L3, L4). Kein Server, kein Netz.
 * Aufruf: NODE_OPTIONS="--require /tmp/reactglobal.cjs" npx tsx scripts/shift-report-check.ts
 */
import { shiftAnswer, shiftQuestion, type AskedShift } from "../src/lib/ai/rules";
import { buildShiftReport, type ReportContext, type ReportShift } from "../src/lib/shift-check-report";
import type { Complaint, JobSite, ScheduleEntry, Task } from "../src/lib/types";

let failed = 0;
const is = (name: string, ok: boolean) => { if (!ok) failed += 1; console.log(`${ok ? "ok  " : "FEHLT"} ${name}`); };

const site = { id: "s1", name: "Praxis Sommer", lat: 48.5, lng: 12.1, radiusM: 150 } as JobSite;
const here = { lat: 48.5, lng: 12.1, at: "" };
const away = { lat: 48.52, lng: 12.1, at: "" };
// Dezember: Berlin = UTC+1, also 08:00 Uhr = 07:00Z.
const plan = (date: string) => ({ id: date, userEmail: "s@x.de", date, startTime: "08:00", endTime: "11:00", label: "Praxis Sommer", title: "Einsatz" }) as ScheduleEntry;
const shift = (id: string, date: string, from: string, to: string, more: Partial<ReportShift> = {}) =>
  ({ id, userEmail: "s@x.de", status: "done", label: "Praxis Sommer", startAt: `${date}T${from}:00.000Z`, endAt: `${date}T${to}:00.000Z`, breaks: [], startGeo: here, endGeo: here, createdAt: "", ...more }) as ReportShift;

const good = shift("a", "2026-12-28", "07:00", "10:00");
const early = shift("b", "2026-12-29", "06:30", "09:20", { earlyReason: "abgeloest", startGeo: away, away: [{ at: "2026-12-29T08:00:00.000Z", distanceM: 900 }] });
const sick = shift("c", "2026-12-27", "07:00", "09:00", { earlyReason: "Mir war übel, Fieber", startGeo: undefined, endGeo: undefined });

const ctx: ReportContext = {
  sites: [site],
  plan: ["2026-12-27", "2026-12-28", "2026-12-29"].map(plan),
  others: [good, early, sick],
  tasks: [{ id: "t", companyId: "c", title: "Bad", forEmail: "s@x.de", date: "2026-12-29", siteName: "Praxis Sommer", areas: [{ id: "1", label: "Bad", icon: "", done: false }], createdAt: "", createdBy: "" } as Task],
  complaints: [{ id: "k", companyId: "c", fromEmail: "", fromName: "", fromLead: false, siteName: "Praxis Sommer", room: "Küche", text: "Boden klebt", status: "offen", createdAt: "2026-12-29T08:30:00.000Z" } as Complaint],
};

const [a, b, c] = [good, early, sick].map((s) => buildShiftReport(s, ctx));
for (const [name, r] of [["passt", a], ["auffällig", b], ["ohne Standort", c]] as const) console.log(`\n# ${name}: ${r.texts.de.title}\n${[...r.texts.de.findings, ...r.texts.de.notes.map((n) => `(${n})`)].join("\n")}`);
console.log("");
is("passt: grün, Alles passt", a.ok && a.verdict === "passt" && a.texts.de.title === "Alles passt");
const codes = b.items.filter((i) => i.level === "finding").map((i) => i.code).sort().join(" ");
is(`auffällig: alle Punkte (${codes})`, codes === "away complaint early.end early.start start.far tasks.open");
is("auffällig: Grund steht dabei", b.texts.de.findings.some((l) => l.includes("Grund: Wurde abgelöst")));
is("alte Felder bleiben für die Apps", Array.isArray(b.points) && b.points.some((p) => p.code === "ort.start.weit"));
is("ohne Standort heißt nie „Alles passt“", c.texts.de.title !== "Alles passt");
is("Gesundheit kommt nirgends vor", !/übel|Fieber/.test(JSON.stringify(c)));
is("vier Sprachen", (["de", "en", "pl", "ru"] as const).every((l) => b.texts[l].findings.length === b.texts.de.findings.length && b.texts[l].title));

const people = [{ name: "Stefan Test", email: "s@x.de" }];
const asked: AskedShift[] = [[good, a], [early, b]].map(([s, r]) => ({ email: "s@x.de", name: "Stefan Test", label: "Praxis Sommer", startAt: (s as ReportShift).startAt, endAt: (s as ReportShift).endAt, minutes: 170, report: r as typeof a }));
const q = (t: string) => shiftQuestion(t, "2026-12-30", people, "chef@x.de");
const q1 = q("Gab es bei Stefans Schicht gestern Auffälligkeiten?"), q2 = q("Was ist protokolliert?"), q3 = q("Wer hat zu früh beendet?");
is("Frage Auffälligkeiten erkannt", q1?.kind === "issues" && q1.from === "2026-12-29" && q1.email === "s@x.de");
is("Frage Protokoll erkannt", q2?.kind === "log" && q2.open);
is("Frage früh beendet erkannt", q3?.kind === "early");
is("andere Sprachen", q("Who left early yesterday?")?.kind === "early" && q("Были проблемы в смене вчера?")?.kind === "issues" && q("Kto wczoraj skończył wcześniej?")?.kind === "early");
for (const no of ["Melde: Scherben im Flur", "Ich habe ein Problem, die Schicht startet nicht", "Wie viel Lohn hat Stefan in der Schicht verdient?", "Plane Stefan morgen 8–12 Uhr", "Wer arbeitet heute?", "Ich bin krank"]) is(`kein Treffer: ${no}`, q(no) === null);
console.log(`\n${shiftAnswer(q1!, asked.slice(1), "de")}\n\n${shiftAnswer(q3!, asked, "de")}\n`);
is("Antwort früh beendet", shiftAnswer(q3!, asked, "de").includes("früher beendet"));

console.log(failed ? `\n${failed} fehlgeschlagen` : "\nAlles gut.");
process.exit(failed ? 1 : 0);
