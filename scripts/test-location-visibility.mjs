// Sichtbarkeits-Matrix: 3 Stufen × 3 Betrachter-Rollen (+ self).
// Start: node --experimental-strip-types scripts/test-location-visibility.mjs
import assert from "node:assert/strict";
import { visibleLocation, effectiveVisibility, liveAllowed } from "../src/lib/location-visibility.ts";

const facts = (visibility) => ({
  visibility,
  site: "Praxis Dr. Sommer",
  start: { lat: 48.5, lng: 12.1 },
  live: { lat: 48.51, lng: 12.11, at: "2026-12-13T08:00:00Z" },
  sitePoint: { lat: 48.52, lng: 12.12 },
});
let n = 0;
const t = (name, fn) => { fn(); n++; console.log("ok -", name); };

// client: nie etwas
for (const v of ["team", "admin", "none"]) t(`client × ${v} → nichts`, () => assert.deepEqual(visibleLocation("client", facts(v)), {}));

// worker
t("worker × team → Objekt + Live-Punkt", () => {
  const r = visibleLocation("worker", facts("team"));
  assert.equal(r.site, "Praxis Dr. Sommer");
  assert.equal(r.geo?.kind, "live");
});
t("worker × team ohne Live → Objekt, kein Start-Punkt", () => {
  const r = visibleLocation("worker", { ...facts("team"), live: undefined });
  assert.equal(r.site, "Praxis Dr. Sommer");
  assert.equal(r.geo, undefined);
});
t("worker × admin → nichts (Negativ-Test)", () => assert.deepEqual(visibleLocation("worker", facts("admin")), {}));
t("worker × none → nichts", () => assert.deepEqual(visibleLocation("worker", facts("none")), {}));

// admin
t("admin × team → Live", () => assert.equal(visibleLocation("admin", facts("team")).geo?.kind, "live"));
t("admin × admin → Live", () => assert.equal(visibleLocation("admin", facts("admin")).geo?.kind, "live"));
t("admin × none → nur Start-Punkt (Negativ-Test)", () => {
  const r = visibleLocation("admin", facts("none"));
  assert.equal(r.geo?.kind, "start");
  assert.equal(r.geo?.lat, 48.5);
});

// Vorrang
t("eigene Wahl schlägt Firmen-Standard", () => assert.equal(effectiveVisibility("none", "team"), "none"));
t("ohne Wahl gilt Firmen-Standard", () => assert.equal(effectiveVisibility(undefined, "team"), "team"));
t("ohne beides gilt admin", () => assert.equal(effectiveVisibility(undefined, undefined), "admin"));
t("Live bei none nie erlaubt", () => assert.equal(liveAllowed("none", true), false));
console.log(`${n} Prüfungen bestanden.`);
