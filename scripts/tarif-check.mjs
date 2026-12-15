// Preis-Prüfung (node --experimental-strip-types scripts/tarif-check.mjs)
import assert from "node:assert/strict";
import * as t from "../src/lib/tarif.ts";

assert.equal(t.monatspreis("free", 15), 0);
assert.equal(t.monatspreis("team", 0), 148, "Mindestpreis Plus");
assert.equal(t.monatspreis("team", 4), 192);
assert.equal(t.monatspreis("team", 15), 720);
assert.equal(t.monatspreis("team", 50), 2100);
assert.equal(t.monatspreis("ultra", 10), 699, "Mindestpreis Ultra");
assert.equal(t.monatspreis("ultra", 15), 1035);
assert.equal(t.monatspreis("ultra", 50), 3025);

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
