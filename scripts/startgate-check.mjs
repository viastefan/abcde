#!/usr/bin/env node
/**
 * Start nur am Objekt (lib/startgate): Prüfung über die echte API.
 *   BASE=http://localhost:3420 node scripts/startgate-check.mjs
 * Braucht einen frischen Datenordner, SCHIFTA_OTP_DEV_ECHO=1 und SCHIFTA_RATELIMIT_MULTIPLIER=100.
 */
const BASE = (process.env.BASE || "http://localhost:3420").replace(/\/$/, "");
const stamp = Date.now().toString(36);
let bad = 0;
const ok = (name, good, extra = "") => { console.log(`${good ? "PASS" : "FAIL"}  ${name}${extra ? ` (${extra})` : ""}`); if (!good) bad += 1; };
async function call(cookie, method, path, body) {
  const res = await fetch(`${BASE}${path}`, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
async function register(name, email) {
  const code = (await call("", "POST", "/api/auth/code/request", { email })).data.devCode || "";
  const res = await fetch(`${BASE}/api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, email, code }) });
  return (res.headers.get("set-cookie") || "").split(";")[0];
}
const stopAll = async (c) => { const s = (await call(c, "GET", "/api/shifts")).data.shifts || []; for (const x of s) if (x.status === "running" || x.status === "paused") await call(c, "PATCH", "/api/shifts", { id: x.id, action: "stop" }); };

// Objekt in Altötting, Punkt gesetzt. 1° Breite sind rund 111 km.
const SITE = { lat: 48.2262, lng: 12.6789 };
const at = (meters, accuracy = 10) => ({ lat: SITE.lat + meters / 111_320, lng: SITE.lng, accuracy });

const chef = await register("Gate Chef", `gate-chef-${stamp}@test.local`);
const anna = await register("Gate Anna", `gate-anna-${stamp}@test.local`);
const comp = await call(chef, "POST", "/api/company", { action: "create", name: "Gate Reinigung" });
ok("Firma angelegt", comp.status < 300, comp.status);
await call(chef, "POST", "/api/company", { action: "site.add", name: "Injoy", lat: SITE.lat, lng: SITE.lng, pinned: true, radiusM: 200 });
await call(chef, "POST", "/api/company", { action: "site.add", name: "Lager", lat: SITE.lat + 0.2, lng: SITE.lng, pinned: true, radiusM: 200 });
const join = await call(anna, "POST", "/api/company", { action: "join", code: comp.data.company?.inviteCode });
ok("Anna ist im Team", join.status < 300, join.status);
const view = (await call(anna, "GET", "/api/company")).data.company;
ok("Regel der Firma: bis 1 km", view?.startRule === "km", view?.startRule);

// ── Angestellte ────────────────────────────────────────────────
let r = await call(anna, "POST", "/api/shifts", { label: "Injoy" });
ok("Ohne Standort startet nichts", r.status === 409 && r.data.reason === "need-location", `${r.status} ${r.data.reason}`);
r = await call(anna, "POST", "/api/shifts", { label: "Injoy", geo: at(2300) });
ok("2,3 km entfernt: kein Start", r.status === 409 && r.data.reason === "too-far" && r.data.distanceM > 2200, `${r.status} ${r.data.reason} ${r.data.distanceM}`);
ok("Die Antwort sagt Entfernung und Grenze", r.data.limitM === 1000 && /2,3 km/.test(r.data.error || ""), r.data.error);
r = await call(anna, "POST", "/api/shifts", { label: "Injoy", geo: at(2300), far: { why: "woanders" } });
ok("Angestellte geben sich nicht selbst frei", r.status === 409 && r.data.reason === "too-far", r.status);
r = await call(anna, "POST", "/api/shifts", { label: "Injoy", geo: at(1150, 200) });
ok("1150 m mit 200 m Messfehler: Start erlaubt", r.status === 201, r.status);
await stopAll(anna);
r = await call(anna, "POST", "/api/shifts", { label: "Injoy", geo: at(1400, 5000) });
ok("Großer Messfehler zählt höchstens 250 m", r.status === 409 && r.data.reason === "too-far", r.status);
r = await call(anna, "POST", "/api/shifts", { label: "Injoy", geo: at(600) });
ok("600 m: Start erlaubt", r.status === 201 && !r.data.shift?.farStart, r.status);
await stopAll(anna);

// ── Freigabe durch die Leitung ─────────────────────────────────
r = await call(anna, "POST", "/api/shifts/release", { site: "Injoy", why: "unterwegs", geo: at(5000) });
ok("„Noch unterwegs“ ist keine Bitte", r.status === 400, r.status);
r = await call(anna, "POST", "/api/shifts/release", { site: "Injoy", why: "woanders", note: "Material holen im Baumarkt", geo: at(5000) });
ok("Bitte um Freigabe angelegt", r.status === 201 && r.data.release?.status === "offen", r.status);
const again = await call(anna, "POST", "/api/shifts/release", { site: "Injoy", why: "woanders", geo: at(5000) });
let open = (await call(chef, "GET", "/api/shifts/release")).data.open || [];
ok("Zweimal tippen ergibt eine Bitte", again.status === 201 && open.length === 1, open.length);
ok("Leitung sieht Grund und Entfernung", open[0]?.whyText && open[0]?.distanceM > 4900, JSON.stringify(open[0] || {}).slice(0, 120));
ok("Anna sieht fremde Bitten nicht", ((await call(anna, "GET", "/api/shifts/release")).data.open || []).length === 0);
r = await call(anna, "PATCH", "/api/shifts/release", { id: open[0].id, ok: true });
ok("Anna entscheidet nicht selbst", r.status === 403, r.status);
r = await call(anna, "POST", "/api/shifts", { label: "Injoy", geo: at(5000) });
ok("Vor der Entscheidung: kein Start", r.status === 409, r.status);
r = await call(chef, "PATCH", "/api/shifts/release", { id: open[0].id, ok: true });
ok("Leitung gibt frei", r.status === 200 && r.data.release?.status === "frei", r.status);
r = await call(chef, "PATCH", "/api/shifts/release", { id: open[0].id, ok: false });
ok("Zweite Entscheidung zählt nicht", r.status === 409, r.status);
r = await call(anna, "POST", "/api/shifts", { label: "Lager", geo: at(5000) });
ok("Die Freigabe gilt nur für dieses Objekt", r.status === 409, r.status);
r = await call(anna, "POST", "/api/shifts", { label: "Injoy", geo: at(5000) });
ok("Mit Freigabe: Start, Grund steht an der Schicht", r.status === 201 && r.data.shift?.farStart?.why === "woanders" && r.data.shift.farStart.byName === "Gate Chef", JSON.stringify(r.data.shift?.farStart || r.data).slice(0, 140));
await stopAll(anna);
r = await call(anna, "POST", "/api/shifts", { label: "Injoy", geo: at(5000) });
ok("Die Freigabe gilt genau einmal", r.status === 409, r.status);
await call(anna, "POST", "/api/shifts/release", { site: "Injoy", why: "woanders", geo: at(5000) });
open = (await call(chef, "GET", "/api/shifts/release")).data.open || [];
await call(chef, "PATCH", "/api/shifts/release", { id: open[0]?.id, ok: false });
r = await call(anna, "POST", "/api/shifts", { label: "Injoy", geo: at(5000) });
ok("Abgelehnt: kein Start", r.status === 409, r.status);

// ── Leitung ────────────────────────────────────────────────────
r = await call(chef, "POST", "/api/shifts", { label: "Injoy", geo: at(70_000) });
ok("Auch die Leitung startet nicht von überall", r.status === 409 && r.data.reason === "too-far" && r.data.lead === true, `${r.status} ${r.data.lead}`);
r = await call(chef, "POST", "/api/shifts", { label: "Injoy", geo: at(70_000), far: { why: "unterwegs" } });
ok("„Noch unterwegs“ gibt nicht frei", r.status === 409, r.status);
r = await call(chef, "POST", "/api/shifts", { label: "Injoy", geo: at(70_000), far: { why: "woanders", note: "Büro" } });
ok("Leitung gibt sich mit Grund selbst frei", r.status === 201 && r.data.shift?.farStart?.self === true, r.status);
await stopAll(chef);

// ── Punkt stimmt nicht ─────────────────────────────────────────
await call(anna, "POST", "/api/shifts/release", { site: "Injoy", why: "punkt", geo: at(2300, 12) });
open = (await call(chef, "GET", "/api/shifts/release")).data.open || [];
ok("Leitung kann den Punkt übernehmen", open[0]?.canPin === true);
r = await call(chef, "PATCH", "/api/shifts/release", { id: open[0]?.id, ok: true, pin: true });
const moved = ((await call(chef, "GET", "/api/company")).data.company?.sites || []).find((s) => s.name === "Injoy");
ok("Punkt liegt jetzt dort, wo Anna steht", r.status === 200 && Math.abs(moved.lat - at(2300).lat) < 1e-5 && moved.pinned === true, `${moved?.lat}`);
r = await call(anna, "POST", "/api/shifts", { label: "Injoy", geo: at(2300, 12) });
ok("Danach startet Anna dort ohne Sonderweg", r.status === 201, r.status);
await stopAll(anna);
r = await call(chef, "PATCH", "/api/shifts/release", { site: "Lager", pin: true, geo: at(40, 400) });
ok("Zu ungenauer Standort setzt keinen Punkt", r.status === 400, r.status);
r = await call(chef, "PATCH", "/api/shifts/release", { site: "Lager", pin: true, geo: at(40, 15) });
ok("Leitung setzt den Punkt auf den eigenen Standort", r.status === 200, r.status);
r = await call(anna, "PATCH", "/api/shifts/release", { site: "Lager", pin: true, geo: at(9000, 15) });
ok("Angestellte verschieben keinen Punkt", r.status === 403, r.status);

// ── Objekt kennt nur den Ort ───────────────────────────────────
r = await call(chef, "POST", "/api/sites", { name: "Praxis", address: "Altötting", spot: { lat: 48.2262, lng: 12.6789, zip: "84503", city: "Altötting" } });
ok("Objekt mit Ort ohne Straße angelegt", r.status < 300, r.status);
const praxis = ((await call(chef, "GET", "/api/company")).data.company?.sites || []).find((s) => s.name === "Praxis");
ok("Die Ortsmitte wird nicht zum Punkt", praxis && !praxis.lat && !praxis.lng && praxis.needsPin === true, JSON.stringify(praxis || {}).slice(0, 160));
r = await call(anna, "POST", "/api/shifts", { label: "Praxis", geo: at(30_000) });
ok("Ohne genauen Punkt sperrt das Objekt niemanden aus", r.status === 201, r.status);
await stopAll(anna);
r = await call(chef, "POST", "/api/sites", { name: "Studio", spot: { lat: 48.2301, lng: 12.6702, here: true } });
const studio = ((await call(chef, "GET", "/api/company")).data.company?.sites || []).find((s) => s.name === "Studio");
ok("„Hier bin ich“ setzt einen genauen Punkt", r.status < 300 && studio?.pinned === true && Math.abs(studio.lat - 48.2301) < 1e-6, JSON.stringify(studio || {}).slice(0, 160));

// ── Regel der Firma ────────────────────────────────────────────
r = await call(anna, "POST", "/api/company", { action: "update", startRule: "frei" });
ok("Angestellte ändern die Regel nicht", r.status === 403, r.status);
r = await call(chef, "POST", "/api/company", { action: "update", startRule: "objekt" });
ok("Regel: nur am Objekt", r.data.company?.startRule === "objekt", JSON.stringify(r.data).slice(0, 100));
r = await call(anna, "POST", "/api/shifts", { label: "Studio", geo: { lat: 48.2301 + 600 / 111_320, lng: 12.6702, accuracy: 10 } });
ok("600 m sind dann zu weit", r.status === 409 && r.data.limitM === 200, `${r.status} ${r.data.limitM}`);
r = await call(anna, "POST", "/api/shifts", { label: "Studio", geo: { lat: 48.2301 + 150 / 111_320, lng: 12.6702, accuracy: 10 } });
ok("150 m: Start erlaubt", r.status === 201, r.status);
await stopAll(anna);
await call(chef, "POST", "/api/company", { action: "update", startRule: "frei" });
r = await call(anna, "POST", "/api/shifts", { label: "Studio", geo: at(50_000) });
ok("Regel „frei“: Start überall, nur markiert", r.status === 201 && r.data.shift?.geoFlag, r.status);
await stopAll(anna);
await call(chef, "POST", "/api/company", { action: "update", startRule: "km" });

// ── Geplanter Einsatz an einem anderen Tag ─────────────────────
const day = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);
const plan = await call(chef, "POST", "/api/admin/assign", { kind: "schedule", forEmail: `gate-anna-${stamp}@test.local`, dates: [day], startTime: "08:00", endTime: "12:00", title: "Studio", label: "Studio" });
const entryId = (((await call(anna, "GET", "/api/schedule")).data.entries || []).find((e) => e.date === day) || {}).id;
if (entryId) {
  r = await call(anna, "POST", "/api/shifts", { label: "Studio", entryId, geo: { lat: 48.2301, lng: 12.6702, accuracy: 10 } });
  ok("Einsatz von übermorgen startet heute nicht", r.status === 409 && r.data.reason === "not-today" && r.data.date === day, `${r.status} ${r.data.reason}`);
} else ok("Einsatz für übermorgen geplant", false, `${plan.status} ${JSON.stringify(plan.data).slice(0, 140)}`);

console.log(bad ? `\n${bad} Fehler` : "\nAlles in Ordnung");
process.exit(bad ? 1 : 0);
