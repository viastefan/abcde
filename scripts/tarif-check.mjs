// Preis-Prüfung (node --experimental-strip-types scripts/tarif-check.mjs)
import assert from "node:assert/strict";
import * as t from "../src/lib/tarif.ts";

assert.equal(t.monatspreis("free", 15), 0);
assert.equal(t.monatspreis("team", 0), 49, "Mindestpreis Plus");
assert.equal(t.monatspreis("team", 5), 49);
assert.equal(t.monatspreis("team", 15), 120);
assert.equal(t.monatspreis("ultra", 5), 79, "Mindestpreis Ultra");
assert.equal(t.monatspreis("ultra", 15), 180);
assert.equal(t.monatspreis("team", 25), 200);
assert.equal(t.monatspreis("team", 26), 206, "Staffel ab dem 26.");
assert.equal(t.monatspreis("team", 50), 350);
assert.equal(t.monatspreis("ultra", 50), 525);
// Leitplanken der Anweisung: bei 15 Mitarbeitern unter PlanD
assert.ok(t.monatspreis("team", 15) < t.plandSchaetzung(15, false));
assert.ok(t.monatspreis("ultra", 15) < t.plandSchaetzung(15, true) - 50);
for (const n of [5, 15, 50]) assert.ok(t.monatspreis("ultra", n) < t.plandSchaetzung(n, true));

// Zählung: Admin (ohne companyId) und Kunden zählen nicht, Entfernte (ohne companyId) auch nicht.
const leute = [
  { role: "lead" },
  { role: "solo", companyId: "c1" },
  { role: "solo", companyId: "c1", memberRole: "worker" },
  { role: "solo", companyId: "c1", memberRole: "client" },
  { role: "solo", companyId: "c2" },
  { role: "solo" },
];
assert.equal(t.abrechenbareMitarbeiter(leute, "c1"), 2);
assert.equal(t.abrechenbareMitarbeiter(leute.slice(0, 1), "c1"), 0);
console.log("tarif-check: ok");
