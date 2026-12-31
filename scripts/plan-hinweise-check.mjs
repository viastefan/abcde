#!/usr/bin/env node
/**
 * Einsatz planen von Hand: die Hinweise stehen da, BEVOR gespeichert wird (Prüfung 31.12.2026, 18.5 und 19.1).
 * Urlaub, Verfügbarkeit, schon eingeteilt, Ruhezeit (auch über Nacht), Stunden am Tag je Land, Stunden in der Woche, dazu Rechte,
 * Ändern, Zeitwunsch, Absage und Tausch.
 *
 *   BASE=http://localhost:3120 DATA=/tmp/daten node scripts/plan-hinweise-check.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = (process.env.BASE || "http://localhost:3113").replace(/\/$/, "");
const DATA = process.env.DATA || process.env.E2E_DATA_DIR || "";
let bad = 0, n = 0;
const step = (name, ok, extra = "") => { n += 1; console.log(`${ok ? "ok    " : "FEHLT "}${name}${extra && !ok ? ` (${extra})` : ""}`); if (!ok) bad += 1; };
const jar = new Map();
async function call(who, method, path, body) {
  const r = await fetch(BASE + path, { method, redirect: "manual", headers: { "Content-Type": "application/json", ...(jar.get(who) ? { Cookie: jar.get(who) } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const c = (r.headers.get("set-cookie") || "").split(";")[0];
  if (c) jar.set(who, c);
  return { status: r.status, ...(await r.json().catch(() => ({}))) };
}
const stamp = Date.now().toString(36), mail = (w) => `${w}-04-${stamp}@test.local`;
async function person(who, name) {
  const { devCode } = await call(who, "POST", "/api/auth/code/request", { email: mail(who) });
  return call(who, "POST", "/api/auth/register", { name, email: mail(who), code: devCode });
}
const day = (k) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7) + 14 + k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
// day(0) ist ein Montag in gut zwei Wochen.
for (const [w, name] of [["chef", "Petra Chefin"], ["lena", "Lena Hofer"], ["volker", "Volker Berg"], ["kunde", "Kurt Kunde"], ["admin", "Adam Admin"], ["fremd", "Frieda Fremd"]]) await person(w, name);
const firma = await call("chef", "POST", "/api/company", { action: "create", name: "Plan GmbH" });
for (const w of ["lena", "volker"]) await call(w, "POST", "/api/company", { action: "join", code: firma.company?.inviteCode });
const cl = await call("chef", "POST", "/api/company", { action: "invite.link", role: "client" });
await call("kunde", "POST", `/api/invite/${cl.token}`);
const ad = await call("chef", "POST", "/api/company", { action: "invite", email: mail("admin"), role: "admin" });
await call("admin", "POST", `/api/invite/${ad.token}`);
await call("fremd", "POST", "/api/company", { action: "create", name: "Fremd GmbH" });
await call("chef", "POST", "/api/sites", { name: "Praxis", address: "Altstadt 1, 84028 Landshut" });
const setFirm = (change) => { const f = join(DATA, "tmax", "companies", `${firma.company.id}.json`), c = JSON.parse(readFileSync(f, "utf8")); writeFileSync(f, JSON.stringify({ ...c, ...change })); };

const look = (forEmail, date, startTime, endTime, who = "chef", more = "") => call(who, "GET", `/api/admin/assign?forEmail=${encodeURIComponent(forEmail)}&startTime=${startTime}&endTime=${endTime}&dates=${date}${more}`);
const types = (r) => (r.hints || []).map((h) => h.type).join(",");
const plan = (forEmail, date, startTime, endTime, more = {}, who = "chef") => call(who, "POST", "/api/admin/assign", { kind: "schedule", forEmail, title: "Praxis", label: "Praxis", startTime, endTime, dates: [date], ...more });
const entries = async (who) => (await call(who, "GET", "/api/schedule")).entries || [];

// Rechte
step("Kraft darf nicht nachsehen", (await look(mail("lena"), day(0), "08:00", "12:00", "volker")).status === 403);
step("Fremde Firma darf nicht nachsehen", (await look(mail("lena"), day(0), "08:00", "12:00", "fremd")).status === 403);
step("Auftraggeber lässt sich nicht einplanen", (await plan(mail("kunde"), day(0), "08:00", "12:00")).status === 400);
step("Eingeladener Admin plant auch die Inhaberin", (await look(mail("chef"), day(0), "08:00", "12:00", "admin")).status === 200);
const cal = await call("chef", "GET", `/api/admin/calendar?from=${day(0)}&to=${day(6)}`);
step("Im Kalender steht das Team, kein Auftraggeber", (cal.members || []).length === 4 && !(cal.members || []).some((m) => m.email === mail("kunde")), String((cal.members || []).map((m) => m.name)));
const calA = await call("admin", "GET", `/api/admin/calendar?from=${day(0)}&to=${day(6)}`);
step("Eingeladener Admin sieht jede Person einmal, auch die Inhaberin", new Set((calA.members || []).map((m) => m.email)).size === 4 && (calA.members || []).length === 4, String((calA.members || []).map((m) => m.name)));

// Frei: kein Hinweis, es wird gespeichert
step("Freier Tag: kein Hinweis", types(await look(mail("lena"), day(0), "14:00", "22:00")) === "");
step("Nachsehen speichert nichts", (await entries("lena")).length === 0);
const first = await plan(mail("lena"), day(0), "14:00", "22:00", { strict: true });
step("Ohne Hinweis speichert `strict` sofort", first.status === 201 && (await entries("lena")).length === 1);
const missing = await call("chef", "POST", "/api/admin/assign", { kind: "schedule", forEmail: mail("lena"), title: "X", startTime: "08:00", endTime: "08:00", dates: [day(5)] });
step("Start gleich Ende wird abgelehnt", missing.status === 400);

// Ruhezeit
const rest = await look(mail("lena"), day(1), "06:00", "10:00");
step("Ruhezeit davor: 8:00 statt 11", types(rest) === "rest" && rest.hints[0].have === "8:00" && rest.hints[0].need === 11 && rest.hints[0].side === "before", JSON.stringify(rest.hints));
const stop = await plan(mail("lena"), day(1), "06:00", "10:00", { strict: true });
step("Mit `strict` fragt der Server zuerst und speichert nicht", stop.status === 409 && stop.reason === "check" && (await entries("lena")).length === 1, JSON.stringify(stop));
const yes = await plan(mail("lena"), day(1), "06:00", "10:00", { strict: true, confirmed: true });
step("Nach dem Ja wird gespeichert", yes.status === 201 && (await entries("lena")).length === 2);
step("Ältere Apps: speichern und Hinweise danach", (() => (yes.warnings || []).some((w) => /nur 8:00 Std\. Ruhe/.test(w)))(), String(yes.warnings));
step("Ruhezeit danach", (await look(mail("lena"), day(-1), "20:00", "23:00")).hints?.some((h) => h.type === "rest" && h.side === "after" && h.have === "15:00") !== true);
const later = await look(mail("lena"), day(0), "05:00", "08:00", "chef");
step("Am selben Tag geteilt ist keine Ruhezeit", types(later) === "" || !types(later).includes("rest"), types(later));

// Nachtschicht
await plan(mail("volker"), day(0), "22:00", "06:00");
const night = await look(mail("volker"), day(1), "08:00", "12:00");
step("Nach der Nachtschicht: 2:00 Ruhe", types(night) === "rest" && night.hints[0].have === "2:00", JSON.stringify(night.hints));
step("Überschneidung mit der Nachtschicht am nächsten Morgen", types(await look(mail("volker"), day(1), "05:00", "09:00")).includes("double"));
step("Neue Nachtschicht vor einem frühen Einsatz", (await look(mail("lena"), day(0), "23:00", "04:00")).hints?.some((h) => h.type === "rest" && h.side === "after" && h.have === "2:00"));
const dbl = await look(mail("lena"), day(0), "20:00", "21:00");
step("Schon eingeteilt, mit Zeit und Objekt", dbl.hints?.[0]?.type === "double" && dbl.hints[0].time === "14:00–22:00" && dbl.hints[0].site === "Praxis", JSON.stringify(dbl.hints));

// Tagesgrenze je Land, Pause zählt nicht
const long = () => look(mail("volker"), day(3), "07:00", "18:30");
const noCap = await look(mail("volker"), day(3), "08:00", "18:30");
step("10:30 mit 45 Minuten Pause sind erlaubt", types(noCap) === "", types(noCap));
let cap = await long();
step("Deutschland: über 10 Stunden", types(cap) === "day-cap" && cap.hints[0].need === 10, JSON.stringify(cap.hints));
if (DATA) {
  setFirm({ region: { country: "AT", state: "9" } });
  step("Österreich: 11 Stunden sind erlaubt", types(await long()) === "", types(await long()));
  cap = await look(mail("volker"), day(3), "06:00", "19:00");
  step("Österreich: über 12 Stunden", types(cap) === "day-cap" && cap.hints[0].need === 12, JSON.stringify(cap.hints));
  setFirm({ region: { country: "CH", state: "ZH" } });
  step("Schweiz: 12,5 Stunden", types(await look(mail("volker"), day(3), "06:00", "19:00")) === "" && types(await look(mail("volker"), day(3), "05:00", "19:30")) === "day-cap");
  setFirm({ region: { country: "DE", state: "BY" } });
}
// Woche
const five = await call("chef", "GET", `/api/admin/assign?forEmail=${encodeURIComponent(mail("admin"))}&startTime=08:00&endTime=18:00&dates=${[0, 1, 2, 3, 4, 5].map(day).join(",")}`);
step("Sechs lange Tage: über 48 Stunden, erst am sechsten", types(five) === "week-cap" && five.hints[0].date === day(5), JSON.stringify(five.hints));

// Urlaub und Verfügbarkeit
await call("lena", "POST", "/api/absences", { kind: "urlaub", from: day(7), to: day(9) });
step("Beantragter Urlaub: Hinweis", types(await look(mail("lena"), day(8), "08:00", "12:00")) === "asked");
const list = await call("chef", "GET", "/api/absences");
const wish = (list.absences || []).find((a) => a.userEmail === mail("lena"));
await call("chef", "PATCH", "/api/absences", { action: "decide", id: wish?.id, decision: "genehmigt" });
const off = await look(mail("lena"), day(8), "08:00", "12:00");
step("Genehmigter Urlaub: Hinweis", types(off) === "absence" && off.hints[0].absence === "urlaub" && off.hints[0].hard === true, JSON.stringify(off.hints));
await call("volker", "POST", "/api/absences", { kind: "krank", from: day(7), to: day(7), note: "Grippe" });
const sick = ((await call("chef", "GET", "/api/absences")).absences || []).find((a) => a.userEmail === mail("volker"));
if (sick?.status === "beantragt") await call("chef", "PATCH", "/api/absences", { action: "decide", id: sick.id, decision: "genehmigt" });
const ill = await look(mail("volker"), day(7), "08:00", "12:00");
step("Krank: Hinweis, im Satz steht nie die Krankheit", types(ill) === "absence" && !/krank|grippe/i.test((ill.warnings || []).join(" ")), JSON.stringify(ill));
await call("volker", "POST", "/api/availability", { date: day(10), kind: "off" });
step("Nicht verfügbar an dem Tag", types(await look(mail("volker"), day(10), "08:00", "12:00")) === "availability");
await call("volker", "POST", "/api/availability", { date: day(11), kind: "window", windows: [{ from: "08:00", to: "12:00" }] });
const win = await look(mail("volker"), day(11), "10:00", "14:00");
step("Nur in einem Zeitfenster verfügbar", types(win) === "availability" && win.hints[0].time === "08:00–12:00", JSON.stringify(win.hints));
step("Im Zeitfenster: kein Hinweis", types(await look(mail("volker"), day(11), "08:00", "12:00")) === "");
step("Nachtschicht zählt nicht als im Fenster 08 bis 12", types(await look(mail("volker"), day(11), "09:00", "03:00")).includes("availability"));

// Ändern: der alte Stand zählt nicht mit
const e1 = (await entries("lena")).find((e) => e.date === day(1));
step("Ändern: der eigene alte Stand ist keine Überschneidung", !types(await look(mail("lena"), day(1), "09:00", "12:00", "chef", `&entryId=${e1.id}`)).includes("double"));
const moveNo = await call("chef", "PATCH", "/api/admin/calendar", { email: mail("lena"), id: e1.id, date: day(1), startTime: "07:00", endTime: "11:00" });
step("Verschieben mit zu kurzer Ruhe: erst fragen", moveNo.status === 409);
const moveYes = await call("chef", "PATCH", "/api/admin/calendar", { email: mail("lena"), id: e1.id, date: day(1), startTime: "07:00", endTime: "11:00", confirmed: true });
step("Verschieben nach dem Ja", moveYes.status === 200 && moveYes.entry?.startTime === "07:00", JSON.stringify(moveYes));

// Zeitwunsch: Hinweise für die Leitung, Entscheiden, Zurückziehen
const ask = await call("lena", "POST", "/api/schedule/request", { id: e1.id, kind: "verschieben", date: day(1), startTime: "05:00", endTime: "08:00", note: "früher" });
step("Kraft fragt eine andere Zeit an", ask.status === 201, JSON.stringify(ask));
const det = await call("chef", "GET", `/api/schedule/detail?id=${e1.id}&email=${encodeURIComponent(mail("lena"))}`);
step("Leitung sieht vor dem Zustimmen, was dagegen spricht", det.canDecide === true && (det.wishHints || []).some((h) => h.type === "rest" && h.have === "7:00"), JSON.stringify(det.wishHints));
step("Kraft sieht diese Hinweise nicht", ((await call("lena", "GET", `/api/schedule/detail?id=${e1.id}`)).wishHints || []).length === 0);
step("Kraft entscheidet nicht selbst", (await call("lena", "PATCH", "/api/schedule/request", { id: e1.id, email: mail("lena"), decision: "genehmigt" })).status === 403);
step("Zurückziehen", (await call("lena", "POST", "/api/schedule/request", { id: e1.id, kind: "zurueckziehen" })).ok === true);
step("Zweites Zurückziehen sagt es", (await call("lena", "POST", "/api/schedule/request", { id: e1.id, kind: "zurueckziehen" })).status === 400);
await call("lena", "POST", "/api/schedule/request", { id: e1.id, kind: "absage", note: "Kind krank" });

// Tausch
step("Auftraggeber sieht die Tauschbörse nicht", (await call("kunde", "GET", "/api/swaps")).status === 403);
step("Zum Tausch anbieten", Boolean((await call("lena", "POST", "/api/swaps", { action: "offer", entryId: e1.id })).entry?.swapOffer));
const seen = await call("volker", "GET", "/api/swaps");
step("Kollege sieht das Angebot, nicht die Begründung der Absage", (seen.offers || []).length === 1 && !JSON.stringify(seen).includes("Kind krank"), JSON.stringify(seen.offers));
const take = await call("volker", "POST", "/api/swaps", { action: "accept", entryId: e1.id, ownerEmail: mail("lena") });
step("Kollege fragt an", take.status === 201);
step("Doppelt anfragen geht nicht", (await call("volker", "POST", "/api/swaps", { action: "accept", entryId: e1.id, ownerEmail: mail("lena") })).status === 400);
step("Kraft gibt nicht selbst frei", (await call("volker", "POST", "/api/swaps", { action: "decide", requestId: take.swap?.id, decision: "genehmigt" })).status === 403);
const board = await call("chef", "GET", "/api/swaps");
step("Leitung sieht vor der Freigabe die Ruhezeit", (board.openRequests || [])[0]?.hints?.some((h) => h.type === "rest" && h.have === "1:00"), JSON.stringify(board.openRequests));
step("Auch der Admin erfährt es", ((await call("admin", "GET", "/api/notifications")).notifications || []).some((x) => x.kind === "swap.request"));
const ok = await call("chef", "POST", "/api/swaps", { action: "decide", requestId: take.swap?.id, decision: "genehmigt" });
const now = (await entries("volker")).find((e) => e.id === e1.id);
step("Freigegeben: der Einsatz steht beim Kollegen, ohne Angebot und ohne alte Absage", ok.status === 200 && now && !now.swapOffer && !now.request && !(await entries("lena")).some((e) => e.id === e1.id), JSON.stringify(now));

// Übertragen und löschen
const back = await call("chef", "POST", "/api/admin/reassign", { entryId: e1.id, fromEmail: mail("volker"), toEmail: mail("lena") });
step("An eine andere Person geben", back.status === 200 && (await entries("lena")).some((e) => e.id === e1.id));
step("Nicht an einen Auftraggeber", (await call("chef", "POST", "/api/admin/reassign", { entryId: e1.id, fromEmail: mail("lena"), toEmail: mail("kunde") })).status === 403);
step("Löschen", (await call("chef", "POST", "/api/admin/assign", { kind: "schedule.delete", forEmail: mail("lena"), entryId: e1.id })).deleted === true);
step("Zweites Löschen sagt es", (await call("chef", "POST", "/api/admin/assign", { kind: "schedule.delete", forEmail: mail("lena"), entryId: e1.id })).status === 404);
const news = ((await call("lena", "GET", "/api/notifications")).notifications || []).map((x) => x.body).join(" ");
step("Mitteilungen nennen den Tag lesbar", !/\b20\d\d-\d\d-\d\d\b/.test(news), news.slice(0, 300));

console.log(bad ? `${bad} von ${n} fehlen` : `Alle ${n} gut`);
process.exit(bad ? 1 : 0);
