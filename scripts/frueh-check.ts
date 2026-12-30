// Prüft den Früh-Zuschlag: Minuten im Früh-Fenster zählen als Früh und nicht zusätzlich als Nacht.
import { categorizeIntervals } from "../src/lib/payroll";
import { DEFAULT_PAYROLL } from "../src/lib/types";
let bad = 0;
const ok = (name: string, cond: boolean, extra = "") => { console.log(`${cond ? "PASS" : "FAIL"}  ${name} ${extra}`); if (!cond) bad++; };
// Mittwoch, 13.01.2027, 04:00 bis 08:00 Uhr Berliner Zeit (Winter, UTC+1)
const iv: [number, number][] = [[Date.UTC(2027, 0, 13, 3, 0), Date.UTC(2027, 0, 13, 7, 0)]];
const aus = categorizeIntervals(iv, DEFAULT_PAYROLL);
ok("Ohne Früh-Zuschlag: 2 h Nacht, 0 Früh", aus.night === 120 && aus.early === 0 && aus.total === 240, JSON.stringify(aus));
const an = categorizeIntervals(iv, { ...DEFAULT_PAYROLL, earlyPct: 15, earlyFrom: "04:00", earlyTo: "06:00" });
ok("Mit Früh 04–06: 2 h Früh, 0 Nacht", an.early === 120 && an.night === 0 && an.total === 240, JSON.stringify(an));
const teil = categorizeIntervals(iv, { ...DEFAULT_PAYROLL, earlyPct: 15, earlyFrom: "05:00", earlyTo: "07:00" });
ok("Früh 05–07: 1 h Nacht, 2 h Früh", teil.night === 60 && teil.early === 120, JSON.stringify(teil));
process.exit(bad ? 1 : 0);
