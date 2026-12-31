// Prüft „Nicht angetreten" (lib/ausfall): ab wann rot, wann gelb, was die Leitung ändert.
import { ausfallOf, fromRecord, sortAusfall, started, type AusfallRecord } from "../src/lib/ausfall";
import type { Absence, ScheduleEntry } from "../src/lib/types";

let bad = 0;
const check = (ok: boolean, what: string) => { console.log((ok ? "ok    " : "FEHLT ") + what); if (!ok) bad++; };
const day = "2026-12-31";
const at = (t: string, d = day) => new Date(`${d}T${t}:00+01:00`).getTime();
const iso = (t: string, d = day) => new Date(at(t, d)).toISOString();
const entry = (x: Partial<ScheduleEntry> = {}): ScheduleEntry => ({ id: "e1", userEmail: "volker@example.org", date: day, startTime: "08:00", endTime: "16:00", title: "Reinigung", label: "Injoy", createdAt: iso("08:00", "2026-12-20"), ...x });
const who = { email: "Volker@example.org", name: "Volker" };
const run = (now: string, o: { e?: ScheduleEntry; shifts?: { startAt: string; endAt?: string }[]; abs?: Absence[]; rec?: Partial<AusfallRecord>; d?: string } = {}) => {
  const e = o.e || entry();
  return ausfallOf({ entry: e, person: who, companyId: "c", shifts: o.shifts || [], absences: o.abs || [], record: o.rec ? ({ id: e.id, companyId: "c", email: "volker@example.org", name: "Volker", date: e.date, startTime: e.startTime, site: "Injoy", art: "ohne", ...o.rec } as AusfallRecord) : null, now: at(now, o.d) });
};
const absence = (x: Partial<Absence>): Absence => ({ id: "a1", companyId: "c", userEmail: "volker@example.org", userName: "Volker", kind: "krank", from: day, to: day, status: "beantragt", createdAt: iso("06:30"), ...x });
const ask = (status: "offen" | "abgelehnt") => entry({ request: { id: "r1", kind: "absage", status, createdAt: iso("07:10") } });

check(run("07:59") === null, "vor Beginn: nichts");
check(run("08:05")?.state === "wartet", "5 Minuten nach Beginn: wartet");
check(run("08:19")?.state === "wartet" && run("08:20")?.state === "fehlt", "ab 20 Minuten: fehlt");
check(run("10:47")?.lateMin === 167 && run("10:47")?.open === true, "10:47: seit 2:47 Std., wartet auf die Leitung");
check(run("10:47", { shifts: [{ startAt: iso("08:40") }] }) === null, "zu spät gestartet ist angetreten");
check(run("10:47", { shifts: [{ startAt: iso("07:10"), endAt: iso("07:30") }] }) === null, "bis eine Stunde früher gestartet zählt");
check(run("10:47", { shifts: [{ startAt: iso("05:00"), endAt: iso("06:30") }] })?.state === "fehlt", "die Schicht davor zählt nicht");
check(run("07:30", { e: ask("offen") })?.state === "angesagt" && run("07:30", { e: ask("offen") })?.ask?.type === "request", "Absage vor Beginn: gelb, ausstehend");
check(run("09:00", { e: ask("abgelehnt") })?.state === "fehlt" && run("09:00", { e: ask("abgelehnt") })?.status === "abgelehnt", "abgelehnte Absage und nicht da: rot");
check(run("09:00", { abs: [absence({})] })?.status === "offen" && run("09:00", { abs: [absence({})] })?.art === "krank", "krank gemeldet, noch offen: gelb");
check(run("09:00", { abs: [absence({ status: "genehmigt" })] })?.status === "genehmigt" && run("09:00", { abs: [absence({ status: "genehmigt" })] })?.open === false, "krank genehmigt: gelb, erledigt");
check(run("09:00", { abs: [absence({ status: "abgelehnt" })] })?.state === "fehlt", "abgelehnte Abwesenheit: rot");
check(run("10:30", { rec: { decision: "kommt", comesAt: "10:30" } })?.state === "kommt" && run("10:41", { rec: { decision: "kommt", comesAt: "10:30" } })?.state === "fehlt", "kommt später: bis zehn Minuten danach ruhig, dann wieder rot");
check(run("12:00", { rec: { decision: "entschuldigt" } })?.state === "angesagt" && run("12:00", { rec: { decision: "entschuldigt" } })?.open === false, "entschuldigt: wird gelb");
check(run("12:00", { rec: { decision: "unentschuldigt" } })?.state === "fehlt" && run("12:00", { rec: { decision: "unentschuldigt" } })?.open === false, "unentschuldigt: bleibt rot, entschieden");
check(run("12:00", { rec: { decision: "unentschuldigt" }, shifts: [{ startAt: iso("08:00"), endAt: iso("16:00") }] }) === null, "Schicht nachgetragen: der Ausfall ist weg");
check(run("09:00", { d: "2027-01-01" })?.state === "fehlt", "am nächsten Tag immer noch rot");
check(started(entry({ startTime: "22:00", endTime: "06:00" }), [{ startAt: iso("22:05") }], at("23:00")), "Nachtschicht über Mitternacht");
check(run("22:30", { e: entry({ startTime: "22:00", endTime: "06:00" }) })?.lateMin === 30, "Nachtschicht: 30 Minuten zu spät");
check(run("10:47", { e: entry({ coverAt: iso("10:40") }) }) === null && run("11:15", { e: entry({ coverAt: iso("10:40") }) })?.state === "wartet" && run("11:31", { e: entry({ coverAt: iso("10:40") }) })?.state === "fehlt", "spät eingesprungen: erst der Weg, dann läuft die Zeit");
check(run("08:21", { e: entry({ coverAt: iso("06:00") }) })?.state === "fehlt", "früh eingesprungen: es zählt der Beginn");
const rec = { id: "e2", companyId: "c", email: "v", name: "V", date: day, startTime: "06:00", site: "Praxis" };
check(fromRecord({ ...rec, art: "absage", status: "genehmigt" }).state === "angesagt" && fromRecord({ ...rec, art: "ohne", decision: "ersatz", toName: "Anna" }).state === "fehlt", "Beleg ohne Einsatz: Absage gelb, Ersatz nach Fehlen rot");
const sorted = sortAusfall([run("10:47", { abs: [absence({})] })!, run("10:47", { rec: { decision: "unentschuldigt" } })!, run("10:47")!]);
check(sorted[0].state === "fehlt" && sorted[0].open && sorted[1].state === "angesagt" && !sorted[2].open, "offen vor erledigt, rot vor gelb");
console.log(bad ? `${bad} Fehler` : "Alles richtig");
process.exit(bad ? 1 : 0);
