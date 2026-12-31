// Leitplanken des Marktplatzes (node --experimental-strip-types scripts/markt-check.mjs)
import assert from "node:assert/strict";
import { BOND, bondDays, noteHints, noteStops } from "../src/lib/market-rules.ts";

const day = (n) => new Date(Date.UTC(2027, 0, 1 + n)).toISOString().slice(0, 10);
assert.equal(bondDays([], day(0)), 1, "erster Auftrag");
assert.equal(bondDays([day(0), day(0)], day(0)), 1, "gleicher Tag zählt einmal");
assert.equal(bondDays([day(0), day(10), day(20)], day(30)), 4, "Hinweis ab dem vierten Tag");
assert.equal(bondDays([day(0)], day(BOND.days)), 1, "nach 90 Tagen fällt der alte Tag heraus");
assert.equal(bondDays([day(0)], day(BOND.days - 1)), 2);
assert.equal(bondDays([day(200), day(201)], day(0)), 1, "weit entfernte Tage zählen nicht");
// Rückwirkend eingeschoben: ein Tag zwischen zwei alten zählt beide Seiten mit.
assert.equal(bondDays([0, 1, 2, 3, 5, 6, 7, 8].map(day), day(4)), 9);
for (const s of ["Bar auf die Hand, 80 Euro", "geht auch ohne Rechnung", "Schwarzarbeit"]) assert(noteStops(s), s);
for (const s of ["Schwarze Flecken am Boden entfernen", "Schwarzer Granit im Bad", "Rechnung an die Zentrale"]) assert(!noteStops(s), s);
for (const s of ["Wir suchen eine Aushilfe", "Melde dich beim Vorarbeiter", "jede Woche dienstags"]) assert(noteHints(s), s);
assert(!noteHints("Böden in drei Büros gewischt, Küche und zwei Bäder sauber."));
console.log("markt-check: ok");
