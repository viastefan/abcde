#!/usr/bin/env node
/**
 * Objekt-Akte gegen einen lokalen Server: anlegen, Punkt setzen, Hinweis leeren, einzelner Einsatz am Objekt, Zugang und Übergabe für die Kraft,
 * Dokumente und Verträge am Objekt, Räume, Fokus, Vor Ort, Rechte. BASE und DATA wie bei konnektor-anmelden-check.mjs.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const BASE = (process.env.BASE || "http://localhost:3113").replace(/\/$/, ""), DATA = process.env.DATA || "/tmp/stundello-daten";
let bad = 0;
const step = (name, ok, extra = "") => { console.log(`${ok ? "ok    " : "FEHLT "}${name}${extra !== "" ? ` (${extra})` : ""}`); if (!ok) bad += 1; };
const call = async (m, path, cookie, body) => {
  const r = await fetch(BASE + path, { method: m, redirect: "manual", headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return { s: r.status, h: r.headers, b: await r.json().catch(() => ({})) };
};
const person = async (name, email) => {
  const { b } = await call("POST", "/api/auth/code/request", "", { email });
  const r = await call("POST", "/api/auth/register", "", { name, email, code: b.devCode });
  return (r.h.get("set-cookie") || "").split(";")[0];
};
const q = encodeURIComponent, st = Date.now().toString(36);
const cm = `chef-07-${st}@test.local`, lm = `lena-07-${st}@test.local`, mm = `marco-07-${st}@test.local`, km = `kunde-07-${st}@test.local`, fm = `fremd-07-${st}@test.local`;
const [chef, lena, marco, fremd] = [await person("Stefan Chef", cm), await person("Lena Kraft", lm), await person("Marco Kraft", mm), await person("Fremde Firma", fm)];
const f = (await call("POST", "/api/company", chef, { action: "create", name: "Glanz 07 GmbH" })).b;
await call("POST", "/api/company", fremd, { action: "create", name: "Andere 07 GmbH" });
for (const c of [lena, marco]) await call("POST", "/api/company", c, { action: "join", code: f.company.inviteCode });
const file = join(DATA, "tmax", "companies", `${f.company.id}.json`), co0 = JSON.parse(readFileSync(file, "utf8"));
co0.tarif = "ultra"; writeFileSync(file, JSON.stringify(co0));

// Anlegen und Punkt
let r = await call("POST", "/api/sites", chef, { name: "Injoy Altötting", spot: { lat: 48.2301, lng: 12.6801, street: "", zip: "84503", city: "Altötting" }, address: "84503 Altötting" });
step("Objekt anlegen", r.s === 200, r.s);
r = await call("POST", "/api/sites", chef, { name: "Parkplatz", spot: { lat: 48.2301, lng: 12.6801, street: "", zip: "84503", city: "Altötting", here: true }, address: "84503 Altötting" });
r = await call("POST", "/api/sites", chef, { name: "Praxis Dr. Sommer", spot: { lat: 48.24, lng: 12.67, street: "Bahnhofstr. 5", zip: "84503", city: "Altötting" }, address: "Bahnhofstr. 5, 84503 Altötting", note: "Schlüssel im Kasten" });
const sites = (await call("GET", "/api/company", chef)).b.company.sites, site = (n) => sites.find((s) => s.name === n);
step("nur Ort: kein falscher Punkt", !site("Injoy Altötting").lat);
step("„Ich stehe am Objekt“ ohne Straße: Punkt bleibt", site("Parkplatz").lat === 48.2301 && site("Parkplatz").pinned === true, JSON.stringify([site("Parkplatz").lat, site("Parkplatz").pinned]));
const P = site("Praxis Dr. Sommer");
r = await call("POST", "/api/sites", chef, { name: P.name, note: "" });
step("Hinweis lässt sich leeren", r.s === 200 && !r.b.site?.note);
step("Kraft darf kein Objekt anlegen", (await call("POST", "/api/sites", lena, { name: "Meins" })).s === 403);

// Akte
r = await call("POST", "/api/objects", chef, { action: "file.save", siteId: P.id, customer: { company: "Praxis Sommer GbR", contactName: "Dr. Sommer", phone: "08671 1234", email: km }, hints: { access: "Schlüssel im Kasten", alarmHint: "Erst Alarm aus", wifiName: "Gast", wifiPassword: "abc" } });
step("Zugang und Auftraggeber speichern", r.s === 200, r.s);
r = await call("POST", "/api/objects", chef, { action: "file.save", siteId: P.id, contract: { billing: "einsatz", amount: 80 } });
step("Preis speichern lässt Zugang stehen", r.b.file?.hints?.access === "Schlüssel im Kasten" && r.b.file?.customer?.phone === "08671 1234");
step("Akte auch über den Namen", (await call("GET", "/api/objects?id=" + q(P.name), chef)).b.object?.site?.id === P.id);
step("Kraft darf die Akte nicht lesen", (await call("GET", "/api/objects?id=" + P.id, lena)).s === 403);
step("Fremde Firma findet das Objekt nicht", (await call("GET", "/api/objects?id=" + P.id, fremd)).s === 404);

// Einzelner Einsatz
r = await call("GET", "/api/objects?hints=" + q(P.name), lena);
step("ohne Einsatz: kein Zugang", !r.b.hints);
const day = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
r = await call("POST", "/api/admin/assign", chef, { kind: "schedule", forEmail: lm, dates: [day], startTime: "08:00", endTime: "10:00", title: "Reinigung", label: P.name });
step("Einsatz planen", r.s === 201, r.s + " " + (r.b.error || ""));
const o = (await call("GET", "/api/objects?id=" + P.id, chef)).b.object || {};
step("Akte zeigt den einzelnen Einsatz", o.entries?.length === 1 && o.entries[0].userEmail === lm, o.entries?.length);
step("Lena gehört zum Objekt, Marco nicht", o.people?.find((p) => p.email === lm)?.assigned === true && o.people?.find((p) => p.email === mm)?.assigned === false);
step("Abgelegtes wird gezählt", o.filed?.complaints?.count === 0 && o.filed?.keys?.count === 0);
r = await call("GET", "/api/objects?hints=" + q(P.name), lena);
step("Lena sieht den Zugang", r.b.hints?.access === "Schlüssel im Kasten");
step("Marco nicht", !(await call("GET", "/api/objects?hints=" + q(P.name), marco)).b.hints);
r = await call("POST", "/api/handover", lena, { site: P.name, text: "Seife ist alle" });
step("Lena schreibt eine Übergabe", r.s === 200, r.s);
step("Marco darf sie nicht lesen", (await call("GET", "/api/handover?site=" + q(P.name), marco)).s === 403);
step("„Mein Objekt“ nennt den nächsten Einsatz", (await call("GET", "/api/objects?mine=" + q(P.name), lena)).b.mine?.next?.length === 1);

// Dokumente und Verträge am Objekt
const pdf = Buffer.from("%PDF-1.4\n%Test").toString("base64");
r = await call("POST", "/api/documents", chef, { upload: crypto.randomUUID(), index: 0, total: 1, fileName: "Plan.pdf", type: "application/pdf", data: pdf, title: "Reinigungsplan", siteName: P.name, visibility: "lead" });
step("Dokument am Objekt ablegen", r.s === 201 && r.b.document?.siteName === P.name, r.s + " " + (r.b.error || ""));
const doc = r.b.document?.id;
const docs = async (c) => ((await call("GET", "/api/documents", c)).b.documents || []).filter((d) => d.siteName === P.name).length;
step("nur für die Leitung: Lena sieht es nicht", (await docs(chef)) === 1 && (await docs(lena)) === 0);
await call("PATCH", "/api/documents", chef, { action: "visibility", id: doc, visibility: "team" });
step("dem Team gezeigt: Lena sieht es", (await docs(lena)) === 1);
step("Kraft kann es nicht löschen", (await call("PATCH", "/api/documents", lena, { action: "delete", id: doc })).s === 403);
r = await call("POST", "/api/agreements", chef, { to: lm, title: "Schlüsselübergabe", text: "Ich habe heute einen Schlüssel für die Praxis bekommen und gebe ihn zurück.", siteName: P.name });
step("Vertrag für dieses Objekt schicken", r.s < 300 && r.b.agreement?.siteName === P.name, r.s + " " + (r.b.error || ""));
step("Vertrag liegt am Objekt", ((await call("GET", "/api/agreements", chef)).b.agreements || []).some((a) => a.siteName === P.name));
r = await call("PATCH", "/api/documents", chef, { action: "delete", id: doc });
step("Dokument löschen", r.s === 200 && (await docs(chef)) === 0);

// Vor Ort, Räume, Fokus
r = await call("PUT", "/api/onsite", chef, { site: P.name, services: [{ id: "unterhalt", rhythm: "Täglich" }] });
step("Reinigungsart", r.s === 200, r.s);
step("Kraft ändert sie nicht", (await call("PUT", "/api/onsite", lena, { site: P.name, services: [{ id: "unterhalt" }] })).s === 403);
r = await call("PUT", "/api/rooms", chef, { site: P.name, rooms: [{ name: "WC" }, { name: "Empfang" }] });
step("Räume", r.b.rooms?.length === 2, r.s);
r = await call("POST", "/api/rooms", lena, { site: P.name, action: "done", room: r.b.rooms?.[0]?.id });
step("Kraft hakt einen Raum ab", r.s === 200, r.s);
r = await call("PUT", "/api/focus", chef, { site: P.name, rules: [{ days: [1, 2, 3, 4, 5, 6, 7], what: "Kursräume", who: lm }] });
step("Fokus anlegen", r.b.rules?.length === 1, r.s);
step("Fokus gilt für Lena, nicht für Marco", (await call("GET", "/api/focus?site=" + q(P.name), lena)).b.today?.length === 1 && (await call("GET", "/api/focus?site=" + q(P.name), marco)).b.today?.length === 0);
r = await call("POST", "/api/signs", chef, { site: P.name, action: "on" });
step("Raum-Schilder anlegen", r.b.rooms?.every((x) => x.code), r.s);
const code = r.b.rooms?.[0]?.code;
step("Schild zeigt Lena den Raum", Boolean((await call("GET", "/api/signs/" + code, lena)).b.team));

// Auftraggeber
r = await call("POST", "/api/company", chef, { action: "invite", email: km, role: "client", site: P.name });
const tok = (r.b.invitePath || r.b.path || "").split("/").pop();
const kunde = await person("Dr. Sommer", km);
if (tok) await call("POST", "/api/company", kunde, { action: "accept", token: tok });
const mine = (await call("GET", "/api/sites", kunde)).b.sites || [];
step("Auftraggeber sieht nur sein Objekt", mine.length === 1 && mine[0].name === P.name, JSON.stringify(mine.map((x) => x.name)) + " " + r.s);
step("Auftraggeber liest keine Akte und keine Übergabe", (await call("GET", "/api/objects?id=" + P.id, kunde)).s === 403 && (await call("GET", "/api/handover?site=" + q(P.name), kunde)).s === 403);
step("Leitung sieht ihn am Objekt", Boolean((await call("GET", "/api/objects?id=" + P.id, chef)).b.object?.client?.email));

// Aus einer Datei
r = await call("POST", "/api/ai/site", chef, { document: true, text: "Auftraggeber: Kita Sonnenhof\nSonnenweg 4\n84503 Altötting\nUnterhaltsreinigung" });
step("Objekt aus dem Text einer Datei", r.b.draft?.name === "Kita Sonnenhof" && r.b.draft?.address === "Sonnenweg 4, 84503 Altötting", JSON.stringify(r.b.draft || r.b.error));
r = await call("POST", "/api/ai/site", chef, { document: true, text: "Rechnung Nr. 5, Betrag 100 €" });
step("ohne Objekt: ein Satz statt eines Fehlers", r.s === 422 && /Datei/.test(r.b.error || ""), r.b.error);

console.log(bad ? `${bad} FEHLT` : "Alles ok");
process.exit(bad ? 1 : 0);
