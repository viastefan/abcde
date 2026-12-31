// Prüft die Fokus-Regeln (lib/focus): Säubern der Eingabe, Wochentag und was an einem Tag für wen gilt.
import { cleanFocus, focusOn, weekdayOf } from "../src/lib/focus";

let bad = 0;
const check = (ok: boolean, what: string) => { console.log((ok ? "ok    " : "FEHLT ") + what); if (!ok) bad++; };
const people = [{ email: "Kerstin@example.org", name: "Kerstin" }, { email: "volker@example.org", name: "Volker" }];

const rules = cleanFocus(
  [
    { days: [2, 1, 1], what: "  Kursräume  " },
    { days: [3, 4], what: "WCs", who: "kerstin@example.org" },
    { days: [5], what: "Sauna" },
    { days: [], what: "ohne Tag" },
    { days: [1], what: "" },
    { days: [1], what: "Fremde", who: "niemand@example.org" },
    { days: [0, 8, 6], what: "Fenster" },
  ],
  "Injoy",
  people,
);
check(rules.length === 4, "vier gültige Regeln bleiben, drei fallen heraus");
check(rules[0].what === "Kursräume" && rules[0].days.join() === "1,2", "Text gesäubert, Tage sortiert und einmalig");
check(rules[1].who === "kerstin@example.org" && rules[1].whoName === "Kerstin", "Person erkannt, Adresse klein geschrieben");
check(rules[3].days.join() === "6", "ungültige Tage 0 und 8 fallen weg");
check(weekdayOf("2026-12-28") === 1 && weekdayOf("2027-01-03") === 7, "Montag ist 1, Sonntag ist 7");
check(focusOn(rules, "2026-12-28", "volker@example.org").map((r) => r.what).join() === "Kursräume", "Montag: Kursräume für alle");
check(focusOn(rules, "2026-12-30", "volker@example.org").length === 0, "Mittwoch: nichts für Volker");
check(focusOn(rules, "2026-12-30", "KERSTIN@example.org").map((r) => r.what).join() === "WCs", "Mittwoch: WCs für Kerstin");
check(focusOn(rules, "2027-01-01", "volker@example.org", "injoy").map((r) => r.what).join() === "Sauna", "Freitag am Objekt: Sauna");
check(focusOn(rules, "2027-01-01", "volker@example.org", "Praxis").length === 0, "anderes Objekt: nichts");
console.log(bad ? `${bad} Fehler` : "Alles richtig");
process.exit(bad ? 1 : 0);
