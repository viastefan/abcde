/**
 * Angestellte starten nur, was für sie geplant ist (Stefan, 02.01.2027: „Wieso kann ich als Putzkraft einfach bei einem Objekt starten,
 * das ich wähle?"). Ohne Einsatz heute: Bitte an die Leitung, Freigabe gilt einmal. Die Leitung selbst und Firmen mit „frei starten" bleiben frei.
 * BASE=http://localhost:3106 E2E_DATA_DIR=<Datenordner> node scripts/start-nur-geplant-check.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const BASE = (process.env.BASE || "http://localhost:3106").replace(/\/$/, ""), DATA = process.env.E2E_DATA_DIR, stamp = Date.now().toString(36);
let bad = 0; const step = (n, ok, x = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${n}${!ok && x ? ` — ${typeof x === "string" ? x : JSON.stringify(x).slice(0, 400)}` : ""}`); if (!ok) bad++; };
const day = (n) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(Date.now() + n * 864e5));
const call = async (cookie, method, path, body) => { const r = await fetch(`${BASE}${path}`, { method, headers: { "Content-Type": "application/json", Cookie: cookie || "" }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, d: await r.json().catch(() => ({})), c: (r.headers.get("set-cookie") || "").split(";")[0] }; };
const neu = async (name, mail) => { const email = `${mail}-${stamp}@test.local`, code = (await call("", "POST", "/api/auth/code/request", { email })).d.devCode; return { email, c: (await call("", "POST", "/api/auth/register", { name, email, code })).c }; };
const edit = (path, f) => { const p = join(DATA, "tmax", path), j = JSON.parse(readFileSync(p, "utf8")); f(j); writeFileSync(p, JSON.stringify(j)); };

const chef = await neu("Karin Chefin", "sp-chef"), lena = await neu("Lena Kraft", "sp-lena");
const firma = (await call(chef.c, "POST", "/api/company", { action: "create", name: "Nur Geplant GmbH" })).d.company;
await call(lena.c, "POST", "/api/company", { action: "join", code: firma.inviteCode });
edit(`companies/${firma.id}.json`, (j) => { j.tarif = "ultra"; j.demo = false; j.locationRequired = false; });
await call(chef.c, "POST", "/api/company", { action: "update", startFree: false });
await call(chef.c, "POST", "/api/company", { action: "site.add", name: "Injoy", lat: 48.22, lng: 12.67 });
await call(chef.c, "POST", "/api/company", { action: "site.add", name: "Büro Nord", lat: 48.14, lng: 11.58 });
const start = (c, label) => call(c, "POST", "/api/shifts", { label, stampId: Math.random().toString(36).slice(2) });
const stop = async (c) => { const s = ((await call(c, "GET", "/api/shifts")).d.shifts || []).find((x) => x.status === "running" || x.status === "paused"); if (s) await call(c, "PATCH", "/api/shifts", { id: s.id, action: "stop" }); return s; };

let r = await start(lena.c, "Injoy"); step("Ohne Plan: Start abgelehnt (not-planned)", r.s === 409 && r.d.reason === "not-planned", r.d);
r = await start(chef.c, "Injoy"); step("Leitung startet ohne Plan", r.s < 300, r.d); await stop(chef.c);
// Bitte an die Leitung, Freigabe, einmal gültig
r = await call(lena.c, "POST", "/api/shifts/release", { site: "Injoy", why: "ohne-plan" }); step("Lena bittet um Freigabe", r.s === 201, r.d);
const open = (await call(chef.c, "GET", "/api/shifts/release")).d.open || []; step("Leitung sieht die Bitte", open.length === 1 && open[0].why === "ohne-plan", open);
step("Leitung hat eine Mitteilung", ((await call(chef.c, "GET", "/api/notifications")).d.notifications || []).some((n) => /Injoy/.test(n.title)));
r = await call(chef.c, "PATCH", "/api/shifts/release", { id: open[0]?.id, ok: true }); step("Leitung gibt frei", r.s < 300 && r.d.release?.status === "frei", r.d);
r = await start(lena.c, "Injoy"); step("Mit Freigabe startet Lena", r.s < 300, r.d); await stop(lena.c);
r = await start(lena.c, "Injoy"); step("Freigabe gilt nur einmal", r.s === 409 && r.d.reason === "not-planned", r.d);
r = await start(lena.c, "Büro Nord"); step("Freigabe gilt nur für dieses Objekt", r.s === 409 && r.d.reason === "not-planned", r.d);
// Mit Einsatz im Plan
r = await call(chef.c, "POST", "/api/admin/assign", { kind: "schedule", forEmail: lena.email, dates: [day(0)], startTime: "00:05", endTime: "23:55", title: "Büro Nord", label: "Büro Nord" });
const planned = ((await call(lena.c, "GET", "/api/schedule")).d.entries || []).some((e) => e.date === day(0) && e.label === "Büro Nord");
step("Einsatz für Lena heute im Plan", planned, r.d);
if (planned) { r = await start(lena.c, "Büro Nord"); step("Geplantes startet ohne Freigabe", r.s < 300, r.d); await stop(lena.c); r = await start(lena.c, "Injoy"); step("Anderes Objekt bleibt gesperrt", r.s === 409 && r.d.reason === "not-planned", r.d); }
// Firma erlaubt freies Starten
r = await call(chef.c, "POST", "/api/company", { action: "update", startFree: true }); step("Leitung stellt auf frei starten", r.s === 200, r.d);
r = await start(lena.c, "Injoy"); step("Danach startet Lena ohne Plan", r.s < 300, r.d); await stop(lena.c);
r = await call(lena.c, "POST", "/api/company", { action: "update", startFree: false }); step("Lena darf die Regel nicht ändern", !r.s < 300, r.d);
console.log(bad ? `\n${bad} FEHLER` : "\nAlles bestanden"); process.exit(bad ? 1 : 0);
