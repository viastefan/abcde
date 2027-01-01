/**
 * Stefans Sätze vom 01.01.2027 über den Konnektor, von Ende zu Ende: „Plane morgen den Einsatz für Stefan" steht bei Stefan und bei der
 * Leitung, „sag den nächsten Termin ab" nimmt ihn wieder heraus. Dazu alle neuen Werkzeuge, Rechte, Auftraggeber und die Rückfrage in der App.
 * BASE=http://localhost:3106 E2E_DATA_DIR=<Datenordner> node scripts/ki-vollzugriff-check.mjs   (Server mit WETTER_BASE=http://localhost:3199)
 */
import { createServer } from "node:http";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const BASE = (process.env.BASE || "http://localhost:3106").replace(/\/$/, ""), DATA = process.env.E2E_DATA_DIR, stamp = Date.now().toString(36);
let bad = 0; const step = (n, ok, x = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${n}${!ok && x ? ` — ${typeof x === "string" ? x : JSON.stringify(x).slice(0, 400)}` : ""}`); if (!ok) bad++; };
const day = (n) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(Date.now() + n * 864e5));
const wetter = createServer((_q, r) => r.end(JSON.stringify({ properties: { timeseries: Array.from({ length: 48 }, (_, h) => ({ time: new Date(Date.now() - 36e5 + h * 36e5).toISOString(), data: { instant: { details: { air_temperature: 3 + (h % 5), wind_speed: 2 } }, next_1_hours: { summary: { symbol_code: "clearsky_day" }, details: { precipitation_amount: 0 } } } })) } }))).listen(3199);
const call = async (cookie, method, path, body) => { const r = await fetch(`${BASE}${path}`, { method, headers: { "Content-Type": "application/json", Cookie: cookie || "" }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, d: await r.json().catch(() => ({})), c: (r.headers.get("set-cookie") || "").split(";")[0] }; };
const neu = async (name, mail) => { const email = `${mail}-${stamp}@test.local`, code = (await call("", "POST", "/api/auth/code/request", { email })).d.devCode; return { email, c: (await call("", "POST", "/api/auth/register", { name, email, code })).c }; };
const ki = (token) => async (name, args = {}) => { const r = await fetch(`${BASE}/api/mcp`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: name ? "tools/call" : "tools/list", params: { name, arguments: args } }) }); const j = await r.json(); if (!name) return j.result?.tools || []; let d = {}; try { d = JSON.parse(j.result?.content?.[0]?.text); } catch {} return { ok: Boolean(j.result) && !j.result.isError, d }; };
const token = async (c) => (await call(c, "POST", "/api/connectors", { action: "token.create", label: "Claude" })).d.token;

const chef = await neu("Karin Chefin", "kv-chef"), stefan = await neu("Stefan Huber", "kv-stefan"), lena = await neu("Lena Kraft", "kv-lena"), kunde = await neu("Petra Kundin", "kv-kunde");
const firma = (await call(chef.c, "POST", "/api/company", { action: "create", name: "Vollzugriff GmbH" })).d.company;
for (const p of [stefan, lena, kunde]) await call(p.c, "POST", "/api/company", { action: "join", code: firma.inviteCode });
const edit = (path, f) => { const p = join(DATA, "tmax", path), j = JSON.parse(readFileSync(p, "utf8")); f(j); writeFileSync(p, JSON.stringify(j)); };
edit(`companies/${firma.id}.json`, (j) => { j.tarif = "ultra"; });
await call(chef.c, "POST", "/api/company", { action: "site.add", name: "Praxis Dr. Sommer", lat: 48.26, lng: 13.02, street: "Hauptstr. 1", zip: "84359", city: "Simbach" });
await call(chef.c, "POST", "/api/company", { action: "site.add", name: "Büro Nord", lat: 48.14, lng: 11.58 });
edit(`users/${encodeURIComponent(kunde.email)}.json`, (j) => { j.memberRole = "client"; });
const sites = (await call(chef.c, "GET", "/api/company")).d.company.sites;
await call(chef.c, "POST", "/api/company", { action: "site.client", siteId: sites.find((s) => s.name.startsWith("Praxis")).id, clientEmail: kunde.email });
const C = ki(await token(chef.c)), S = ki(await token(stefan.c)), K = ki(await token(kunde.c));

const tools = await C(""); step(`Werkzeuge der Leitung (${tools.length})`, tools.length >= 70, tools.length);
step("Kein Werkzeug für Schichtstart, Krankheit oder Lohn", !tools.some((t) => /shift_start|shift_stop|clock|sick|payroll|wage/.test(t.name)));

// „Plane morgen den Einsatz für Stefan"
const plan = async (n, who = "Stefan", start = "08:00", end = "11:00") => C("stundello_schedule_create", { forEmail: who, date: day(n), startTime: start, endTime: end, title: "Praxis Dr. Sommer", label: "Praxis Dr. Sommer" });
const a = await plan(1); step("Plane morgen den Einsatz für Stefan (nur mit Namen)", a.ok, a.d);
const seiner = async () => (await call(stefan.c, "GET", "/api/schedule")).d.entries || [];
const alle = async () => ((await call(chef.c, "GET", `/api/admin/calendar?from=${day(0)}&to=${day(20)}`)).d.members || []).flatMap((m) => m.entries.map((e) => ({ ...e, email: m.email })));
step("steht bei Stefan in der App", (await seiner()).some((e) => e.date === day(1) && e.startTime === "08:00"));
step("steht im Plan der Leitung", (await alle()).some((e) => e.email === stefan.email && e.date === day(1)));
const post = async (c) => (await call(c, "GET", "/api/notifications")).d.notifications || [];
step("Stefan hat eine Mitteilung", (await post(stefan.c)).length > 0);
// „Schau mal auf den nächsten Termin, sag den ab" (Leitung, für Stefan)
const b = await C("stundello_schedule_cancel", { forEmail: "Stefan" }); step("Sag Stefans nächsten Termin ab", b.ok && b.d.stand === "abgesagt", b.d);
step("bei Stefan weg, bei der Leitung weg", !(await seiner()).length && !(await alle()).some((e) => e.email === stefan.email));
step("Stefan weiß Bescheid", (await post(stefan.c)).some((n) => /gestrichen/i.test(n.title)));
// Stefan selbst über seine KI: Anfrage an die Leitung
await plan(2); await plan(3, "Stefan", "09:00", "12:00"); await plan(2, "Lena", "13:00", "15:00");
const c = await S("stundello_schedule_cancel", {}); step("Stefan: sag meinen nächsten Termin ab → Anfrage", c.ok && c.d.stand === "angefragt" && c.d.einsatz.tag === day(2), c.d);
step("Leitung sieht die Absage", (await alle()).some((e) => e.email === stefan.email && e.request?.kind === "absage" && e.request.status === "offen"));
const off = await C("stundello_requests_list"); step("Offene Anfragen lesen", off.d.offen?.length === 1, off.d);
const dec = await C("stundello_schedule_request_decide", { entryId: off.d.offen?.[0]?.entryId, decision: "genehmigt" }); step("Absage genehmigen", dec.ok, dec.d);
step("Danach nur noch ein Einsatz bei Stefan", (await seiner()).length === 1);
const up = await C("stundello_schedule_update", { forEmail: "Stefan", date: day(3), newStart: "10:00", newEnd: "13:00" }); step("Uhrzeit ändern", up.ok && (await seiner())[0]?.startTime === "10:00", up.d);
const mv = await C("stundello_schedule_move", { entryId: (await seiner())[0].id, toEmail: "Lena" }); step("An Lena geben (mit Namen)", mv.ok && !(await seiner()).length, mv.d);
const many = await C("stundello_schedule_cancel", { siteName: "Praxis" }); step("Mehrere passen: fragt nach, sagt nichts ab", !many.ok && many.d.auswahl?.length === 2 && (await alle()).length === 2, many.d);
const fremd = await S("stundello_schedule_cancel", { forEmail: "Lena" }); step("Stefan darf Lenas Termin nicht absagen", !fremd.ok && (await alle()).length === 2, fremd.d);
// Aufgaben
const ta = await C("stundello_task_create", { forEmail: "Stefan", title: "Fenster putzen", areas: ["Flur", "Küche"], date: day(0) }); step("Aufgabe für Stefan", ta.ok, ta.d);
step("Aufgabe ändern", (await C("stundello_task_update", { taskTitle: "Fenster", dueTime: "16:00", priority: "hoch" })).ok);
const td = await S("stundello_task_done", { taskTitle: "Fenster putzen" }); step("Stefan: Aufgabe fertig", td.ok, td.d);
step("Stefan darf sie nicht löschen", !(await S("stundello_task_delete", { taskTitle: "Fenster" })).ok);
step("Leitung löscht sie", (await C("stundello_task_delete", { taskTitle: "Fenster" })).ok);
// Geräte, Schlüssel, Material, Beanstandung, Notiz, Urlaub, Vertrag, Chat, Objekt
for (const [n, f, x, args, prove] of [
  ["Gerät anlegen", C, "device_save", { art: "anlegen", name: "Sauger 1", kind: "Staubsauger", siteName: "Büro Nord" }],
  ["Defekt melden", C, "device_defect", { name: "Sauger", text: "Kabel gebrochen" }],
  ["Geräte lesen", C, "devices_list", {}, (d) => d.geraete?.[0]?.defects?.length === 1],
  ["Defekt behoben", C, "device_save", { art: "defekt_behoben", name: "Sauger 1" }],
  ["Schlüssel anlegen", C, "key", { art: "anlegen", siteName: "Büro Nord", label: "Haustür" }],
  ["Schlüssel an Lena", C, "key", { art: "ausgeben", siteName: "Büro Nord", forEmail: "Lena" }],
  ["Schlüssel lesen", C, "keys_list", {}, (d) => d.schluessel?.[0]?.holderName === "Lena Kraft"],
  ["Beanstandung", C, "complaint_create", { text: "Fenster streifig", siteName: "Büro Nord" }],
  ["Beanstandung an Lena, in Arbeit", C, "complaint_update", { siteName: "Büro Nord", assigneeEmail: "Lena", status: "in_arbeit" }],
  ["Beanstandungen lesen", C, "complaints_list", {}, (d) => d.beanstandungen?.[0]?.status === "in_arbeit" && d.beanstandungen[0].assigneeName === "Lena Kraft"],
  ["Material bestellen", S, "material_order", { siteName: "Praxis Dr. Sommer", items: [{ label: "Glasreiniger", qty: "2" }] }],
  ["Material lesen", C, "materials_list", {}, (d) => d.bestellungen?.length === 1],
  ["Urlaubskonto", S, "vacation", {}, (d) => Boolean(d.eigenes) && !d.team],
  ["Urlaub beantragen", S, "absence_request", { kind: "urlaub", from: day(30), to: day(33) }],
  ["Urlaub zurückziehen", S, "absence_cancel", {}],
  ["Kundenvertrag", C, "contract_save", { art: "anlegen", client: "Dr. Sommer", hourlyRate: 32, site: "Praxis Dr. Sommer" }],
  ["Vertrag ändern", C, "contract_save", { art: "aendern", client: "Sommer", hourlyRate: 34 }],
  ["Verträge lesen", C, "contracts_list", {}, (d) => d.vertraege?.[0]?.hourlyRate === 34],
  ["Rechnungen lesen", C, "invoices_list", {}],
  ["Objekt umbenennen", C, "site_update", { siteName: "Büro Nord", newName: "Büro Süd" }],
  ["Kontrollen lesen", C, "inspections_list", {}], ["Bewertungen lesen", C, "ratings_list", {}], ["Notizen lesen", C, "notes_list", {}], ["Dokumente lesen", C, "documents_list", {}], ["Einladungen lesen", C, "invites_list", {}],
  ["Nachricht an Lena", C, "chat_send", { toEmail: "Lena", body: "Bitte morgen die Fenster." }],
  ["Chat lesen", C, "chat_read", { person: "Lena" }, (d) => d.nachrichten?.length === 1],
  ["Wetter am Objekt", C, "weather", { ort: "Praxis Dr. Sommer" }, (d) => d.jetzt?.himmel === "sonnig" && d.tage?.length >= 2],
]) { const r = await f(`stundello_${x}`, args); step(n, r.ok && (!prove || prove(r.d)), r.d); }
for (const x of ["contracts_list", "invoices_list", "ratings_list", "invites_list", "inspections_list"]) step(`Stefan sieht nicht: ${x}`, !(await S(`stundello_${x}`)).ok);
// Auftraggeber
await plan(4, "Stefan", "07:00", "09:00");
const kt = (await K("")).map((t) => t.name); step("Kunde: nur eigene Werkzeuge", kt.includes("stundello_visit_request") && !kt.some((n) => /schedule|team|task|key/.test(n)), kt);
step("Kunde erreicht Team-Werkzeuge auch mit Namen nicht", !(await K("stundello_schedule_cancel", {})).ok && !(await K("schifta_schedule_cancel", {})).ok);
const kv = await K("stundello_visit_request", { art: "absagen" }); step("Kunde: sag den nächsten Termin ab", kv.ok && /Termin absagen: Praxis/.test(kv.d.gesendet), kv.d);
step("steht im Chat der Leitung, ohne Namen des Teams", JSON.stringify((await call(chef.c, "GET", `/api/chat?with=${encodeURIComponent(kunde.email)}`)).d).includes("Termin absagen") && !/Lena|Stefan/.test(JSON.stringify(kv.d)));
const kr = await K("stundello_rate", { sterne: 5 }); step("Kunde bewertet", kr.ok, kr.d);
// In der App: Nello fragt zuerst, dann passiert es
const frage = (await call(stefan.c, "POST", "/api/ai/ask", { text: "Sag meinen nächsten Termin ab" })).d; step("App: Karte mit genau diesem Termin", Boolean(frage.pendingId) && /Praxis Dr\. Sommer/.test(frage.pending?.[0]?.label), frage);
step("App: vor dem Ja ist nichts passiert", !(await seiner()).some((e) => e.request));
await call(stefan.c, "POST", "/api/ai/ask", { confirm: true, pendingId: frage.pendingId }); step("App: nach dem Ja ist die Absage da", (await seiner()).some((e) => e.request?.kind === "absage"));
const kf = (await call(kunde.c, "POST", "/api/ai/ask", { text: "Bitte sag den nächsten Termin ab" })).d; step("Kunde in der App: Karte", Boolean(kf.pendingId), kf);
const kj = (await call(kunde.c, "POST", "/api/ai/ask", { confirm: true, pendingId: kf.pendingId })).d; step("Kunde in der App: gesendet", kj.actions?.length === 1, kj);
// Früher anfangen: Anfrage, Nellos Prüfung, Push, Freigabe, einmal nachfragen
const spaet = (h) => { const d = new Date(Date.now() + h * 36e5), f = (o) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", ...o }).format(d); return { date: f({}), time: new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(d) }; };
const bald = spaet(3), ende = spaet(5), e1 = (await C("stundello_schedule_create", { forEmail: "Lena", date: bald.date, startTime: bald.time, endTime: ende.time, title: "Praxis Dr. Sommer", label: "Praxis Dr. Sommer" })).d.entry;
const fr = await call(lena.c, "POST", "/api/shifts/release", { why: "frueher", entryId: e1?.id }); step("Früher anfangen: angefragt, Nello hat geprüft", fr.s === 201 && Boolean(fr.d.release?.check?.text), fr.d);
step("Leitung bekommt die Mitteilung", (await post(chef.c)).some((n) => /Lena möchte früher anfangen/.test(n.title)));
step("Sofort noch einmal nachfragen geht nicht", (await call(lena.c, "POST", "/api/shifts/release", { again: fr.d.release?.id })).d.asked === false);
step("Ein anderer darf es nicht freigeben", (await call(stefan.c, "PATCH", "/api/shifts/release", { id: fr.d.release?.id, ok: true })).s === 403);
step("Leitung gibt frei", (await call(chef.c, "PATCH", "/api/shifts/release", { id: fr.d.release?.id, ok: true })).d.release?.status === "frei");
step("Lena sieht die Freigabe", (await call(lena.c, "GET", "/api/shifts/release")).d.mine?.status === "frei" && (await post(lena.c)).some((n) => n.title === "Du kannst starten"));
const weit = await C("stundello_schedule_create", { forEmail: "Lena", date: day(6), startTime: "08:00", endTime: "09:00", title: "Praxis Dr. Sommer", label: "Praxis Dr. Sommer" }); step("Mehr als zwölf Stunden vorher: zu früh", (await call(lena.c, "POST", "/api/shifts/release", { why: "frueher", entryId: weit.d.entry?.id })).s === 400);
// „Erst freigeben": der Wunsch nennt den Termin und trifft genau diesen
await call(chef.c, "POST", "/api/connectors/wishes", { action: "mode", mode: "freigabe" });
await call(chef.c, "PATCH", "/api/connectors/wishes", { mode: "freigabe" });
const w = await C("stundello_schedule_cancel", { forEmail: "Lena" }), ws = (await call(chef.c, "GET", "/api/connectors/wishes")).d;
step("Erst freigeben: wartet und nennt den Termin", w.d.status === "wartet_auf_freigabe" && /Lena Kraft, Praxis/.test(JSON.stringify(ws.wishes)), { w: w.d, ws });
console.log(bad ? `\n${bad} Fehler` : "\nAlle Schritte bestanden."); wetter.close(); process.exit(bad ? 1 : 0);
