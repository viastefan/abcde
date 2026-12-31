/** Prüft, wer als „mit dabei" im Kalender der Kraft steht (src/lib/crew.ts). Aufruf: npx tsx scripts/crew-check.ts */
import { crewOf, overlaps } from "../src/lib/crew";
import type { ScheduleEntry } from "../src/lib/types";
let bad = 0;
const check = (ok: boolean, what: string) => { console.log(`${ok ? "ok   " : "FEHLT"} ${what}`); if (!ok) bad++; };
const e = (x: Partial<ScheduleEntry>): ScheduleEntry => ({ id: "1", userEmail: "ich@x.de", date: "2027-01-04", startTime: "08:00", endTime: "11:00", title: "Reinigung", label: "Injoy", createdAt: "", ...x }) as ScheduleEntry;
const volker = (x: Partial<ScheduleEntry>) => [{ person: { name: "Volker", email: "Volker@x.de" }, entries: [e(x)] }];
check(crewOf(e({}), volker({}))[0]?.email === "volker@x.de", "gleiche Schicht: Volker ist dabei");
check(crewOf(e({}), volker({ startTime: "10:30", endTime: "12:00" })).length === 1, "halbe Stunde gemeinsam reicht");
check(crewOf(e({}), volker({ startTime: "11:00", endTime: "12:00" })).length === 0, "danach: nicht dabei");
check(crewOf(e({}), volker({ label: "injoy " })).length === 1, "Groß und klein, Leerzeichen egal");
check(crewOf(e({}), volker({ label: "Praxis" })).length === 0, "anderes Objekt: nicht dabei");
check(crewOf(e({}), volker({ date: "2027-01-05" })).length === 0, "anderer Tag: nicht dabei");
check(overlaps({ startTime: "22:00", endTime: "06:00" }, { startTime: "23:00", endTime: "02:00" }), "Nachtschicht über Mitternacht");
check(overlaps({ startTime: "08:00" }, { startTime: "15:00", endTime: "16:00" }), "ohne Ende gilt der Rest des Tages");
check(crewOf(e({ label: "", title: "" }), volker({ label: "", title: "" })).length === 0, "ohne Objekt niemand");
console.log(bad ? `${bad} Fehler` : "Alles richtig"); process.exit(bad ? 1 : 0);
