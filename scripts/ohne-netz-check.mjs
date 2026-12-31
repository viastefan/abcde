#!/usr/bin/env node
/**
 * Schicht ohne Netz nachreichen (`api/shifts/offline`, lib/shift-offline): Prüfung über die echte API.
 *   BASE=http://localhost:3120 node scripts/ohne-netz-check.mjs
 * Braucht SCHIFTA_OTP_DEV_ECHO=1.
 */
import { randomUUID } from "node:crypto";
const BASE = (process.env.BASE || "http://localhost:3120").replace(/\/$/, "");
const tag = Date.now().toString(36);
let bad = 0;
const ok = (name, good, extra = "") => { console.log(`${good ? "PASS" : "FAIL"}  ${name}${extra !== "" ? ` (${extra})` : ""}`); if (!good) bad += 1; };
async function call(cookie, method, path, body) {
  const res = await fetch(`${BASE}${path}`, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
async function person(name) {
  const email = `${name.toLowerCase()}-03-${tag}@test.local`;
  const code = (await call("", "POST", "/api/auth/code/request", { email })).data.devCode || "";
  const res = await fetch(`${BASE}/api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: `${name} Test`, email, code }) });
  return (res.headers.get("set-cookie") || "").split(";")[0];
}
const min = (n) => new Date(Date.now() - n * 60_000).toISOString();
const near = (a, b, s = 5) => Math.abs(Date.parse(a || 0) - Date.parse(b)) < s * 1000;
const send = (c, stamps, sentAt = new Date().toISOString()) => call(c, "POST", "/api/shifts/offline", { sentAt, stamps });
const list = async (c) => (await call(c, "GET", "/api/shifts")).data.shifts || [];
const states = (r) => (r.data.results || []).map((x) => x.status).join(",");

const chef = await person("Chefnetz"), anna = await person("Annanetz");
const firm = (await call(chef, "POST", "/api/company", { action: "create", name: "Netz GmbH" })).data.company;
const SITE = { lat: 48.2262, lng: 12.6789 };
await call(chef, "POST", "/api/company", { action: "site.add", name: "Injoy", ...SITE, pinned: true, radiusM: 200 });
await call(chef, "POST", "/api/company", { action: "site.add", name: "Praxis", lat: 48.3, lng: 12.7, pinned: true, radiusM: 200 });
await call(anna, "POST", "/api/company", { action: "join", code: firm?.inviteCode });
ok("Firma, Objekte, Kraft", Boolean(firm?.id && anna));

// 1. Ganze Schicht ohne Netz
const [a, p, w, e] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
const day = [
  { id: a, kind: "start", at: min(240), label: "Injoy", geo: { ...SITE, accuracy: 12 } },
  { id: p, kind: "pause", at: min(180), startId: a },
  { id: w, kind: "resume", at: min(150), startId: a },
  { id: e, kind: "stop", at: min(60), startId: a, earlyReason: "fertig", geo: { ...SITE, accuracy: 12 } },
];
ok("ohne Anmeldung 401", (await call("", "POST", "/api/shifts/offline", { stamps: day })).status === 401);
let r = await send(anna, day);
let s = (r.data.shifts || [])[0];
ok("Start, Pause, Weiter, Ende angenommen", r.status === 200 && states(r) === "ok,ok,ok,ok", `${r.status} ${states(r)}`);
ok("echte Uhrzeiten", near(s?.startAt, day[0].at) && near(s?.endAt, day[3].at) && near(s?.breaks?.[0]?.startAt, day[1].at) && near(s?.breaks?.[0]?.endAt, day[2].at), `${s?.startAt} bis ${s?.endAt}`);
ok("als ohne Netz erfasst markiert, Grund dabei", s?.offline === true && s?.earlyReason === "fertig" && s?.stamps?.length === 4 && s.stamps.every((x) => x.late));
ok("Standort trägt die Zeit des Tipps", near(s?.startGeo?.at, day[0].at));
r = await send(anna, day);
ok("doppelt geschickt ändert nichts", states(r) === "already,already,already,already" && (await list(anna)).length === 1, states(r));
const chain = (await call(chef, "GET", "/api/admin/protocol")).data;
const words = JSON.stringify(chain);
ok("Protokoll nennt Nachreichung", (words.match(/nachgereicht um/g) || []).length >= 4, (words.match(/nachgereicht um/g) || []).length);
ok("Prüfkette ist heil", !/"valid":false/.test(words));

// 2. Mit Netz gestartet, Antwort verloren, dann nachgereicht
const lost = randomUUID();
const on = await call(anna, "POST", "/api/shifts", { stampId: lost, label: "Injoy", geo: { ...SITE, accuracy: 10 } });
const twice = await call(anna, "POST", "/api/shifts", { stampId: lost, label: "Injoy", geo: { ...SITE, accuracy: 10 } });
ok("Start zweimal mit derselben Kennung: eine Schicht", on.status === 201 && twice.data.already === true && twice.data.shift?.id === on.data.shift?.id, twice.status);
const p2 = randomUUID();
r = await send(anna, [{ id: lost, kind: "start", at: min(0), label: "Injoy" }, { id: p2, kind: "pause", at: min(0), startId: lost }]);
ok("Start war da, Pause kommt dazu", states(r) === "already,ok" && r.data.shifts.find((x) => x.id === on.data.shift.id)?.status === "paused", states(r));
r = await call(anna, "PATCH", "/api/shifts", { id: on.data.shift.id, action: "pause", stampId: p2 });
ok("Pause mit derselben Kennung noch einmal: kein Fehler", r.status === 200 && r.data.already === true, r.status);
const other = randomUUID();
r = await send(anna, [{ id: other, kind: "start", at: min(0), label: "Praxis" }, { id: randomUUID(), kind: "stop", at: min(0), startId: other }]);
ok("anderes Objekt, während eine läuft: klare Absage, nichts beendet", states(r) === "refused,refused" && r.data.results[0].reason === "running" && /trag die Zeit nach/i.test(r.data.results[0].error) && r.data.shifts.some((x) => x.status === "paused"), r.data.results?.[0]?.error);
r = await send(anna, [{ id: randomUUID(), kind: "stop", at: min(0), shiftId: on.data.shift.id }]);
ok("Ende über die Kennung vom Server", states(r) === "ok" && !r.data.shifts.some((x) => !x.endAt), states(r));

// 3. Falsch gestellte Uhr: zwei Stunden vor
const bert = await person("Bertnetz");
await call(bert, "POST", "/api/company", { action: "join", code: firm?.inviteCode });
const ahead = (n) => new Date(Date.now() + 120 * 60_000 - n * 60_000).toISOString(), b1 = randomUUID();
r = await send(bert, [{ id: b1, kind: "start", at: ahead(90), label: "Injoy" }, { id: randomUUID(), kind: "stop", at: ahead(30), startId: b1 }], ahead(0));
s = (r.data.shifts || [])[0];
ok("Uhr zwei Stunden vor: ausgeglichen", states(r) === "ok,ok" && near(s?.startAt, min(90), 10) && near(s?.endAt, min(30), 10), `${s?.startAt} bis ${s?.endAt}`);
ok("Protokoll nennt die falsche Uhr", /ging 120 min vor/.test(JSON.stringify((await call(chef, "GET", "/api/admin/protocol")).data)));
r = await call(bert, "POST", "/api/shifts/offline", { stamps: [{ id: randomUUID(), kind: "start", at: ahead(0), label: "Injoy" }] });
ok("Zukunft ohne sentAt: bleibt beim Gerät, nichts eingetragen", r.status === 200 && r.data.results.length === 0 && r.data.shifts.length === 1, states(r));

// 4. Überschneidung und Alter
const inside = randomUUID();
r = await send(bert, [{ id: inside, kind: "start", at: min(60), label: "Injoy" }, { id: randomUUID(), kind: "stop", at: min(10), startId: inside }]);
s = r.data.shifts?.find((x) => x.stamps?.some((y) => y.id === inside));
ok("Start mitten in fertiger Schicht beginnt an deren Ende", states(r) === "ok,ok" && near(s?.startAt, min(30), 10) && near(s?.endAt, min(10), 10), s?.startAt);
const before = randomUUID();
r = await send(bert, [{ id: before, kind: "start", at: min(200), label: "Injoy" }, { id: randomUUID(), kind: "stop", at: min(60), startId: before }]);
s = r.data.shifts?.find((x) => x.stamps?.some((y) => y.id === before));
ok("Zeit vor einer anderen Schicht bleibt erhalten und endet an deren Anfang", near(s?.startAt, min(200), 10) && near(s?.endAt, min(90), 15), `${s?.startAt} bis ${s?.endAt}`);
const old = randomUUID(), n = (await list(bert)).length;
r = await send(bert, [{ id: old, kind: "start", at: min(9 * 1440), label: "Injoy" }, { id: randomUUID(), kind: "stop", at: min(9 * 1440 - 60), startId: old }]);
ok("neun Tage alt: Absage mit Weg, keine falsche Schicht", states(r) === "refused,refused" && r.data.results[0].reason === "too-old" && (await list(bert)).length === n, r.data.results?.[0]?.error);
const three = randomUUID();
r = await send(bert, [{ id: three, kind: "start", at: min(3 * 1440), label: "Praxis" }, { id: randomUUID(), kind: "stop", at: min(3 * 1440 - 240), startId: three }]);
s = r.data.shifts?.find((x) => x.stamps?.some((y) => y.id === three));
ok("drei Tage alt: vier Stunden, nicht drei Tage", states(r) === "ok,ok" && Math.round((Date.parse(s.endAt) - Date.parse(s.startAt)) / 60_000) === 240);

// 5. Kaputtes und Fremdes
r = await send(bert, [{ id: "kurz", kind: "start", at: min(1) }, { id: randomUUID(), kind: "tanzen", at: min(1) }, { id: randomUUID(), kind: "stop", at: "gestern", shiftId: "x" }, null, 7]);
ok("Müll bricht nichts", r.status === 200 && r.data.results.every((x) => x.status === "refused"), `${r.status} ${states(r)}`);
r = await send(bert, [{ id: randomUUID(), kind: "stop", at: min(1), shiftId: on.data.shift.id }]);
ok("fremde Schicht lässt sich nicht beenden", states(r) === "refused", r.data.results?.[0]?.error);
r = await send(bert, [{ id: randomUUID(), kind: "stop", at: min(1), startId: a }]);
ok("fremder Start wird nicht gefunden", states(r) === "refused" && r.data.results[0].reason === "no-shift");

// 6. Zu weit weg: ohne Netz gesperrt wird nicht, aber die Leitung sieht es
const cleo = await person("Cleonetz");
await call(cleo, "POST", "/api/company", { action: "join", code: firm?.inviteCode });
const farId = randomUUID();
r = await send(cleo, [{ id: farId, kind: "start", at: min(45), label: "Injoy", geo: { lat: SITE.lat + 0.03, lng: SITE.lng, accuracy: 10 } }]);
s = (r.data.shifts || [])[0];
ok("3 km entfernt ohne Netz: angenommen und markiert", states(r) === "ok" && s?.geoFlag?.distanceM > 3000 && s.status === "running", s?.geoFlag?.distanceM);
const live = (await call(chef, "GET", "/api/live?who=1")).data;
ok("Leitung sieht die laufende Schicht", JSON.stringify(live).includes("cleonetz"));
await new Promise((d) => setTimeout(d, 1500));
const notes = ((await call(chef, "GET", "/api/notifications?box=inbox&limit=50")).data.notifications || []).map((x) => `${x.title} | ${x.body}`);
ok("Nachricht an die Leitung sagt es", notes.some((x) => /Cleonetz hat den Dienst begonnen.*ohne Netz erfasst/.test(x)), notes.find((x) => x.includes("Cleonetz")));
ok("ganze Schicht nachgereicht: nur die Nachricht vom Ende", !notes.some((x) => /Bertnetz hat den Dienst begonnen/.test(x)) && notes.some((x) => /Bertnetz hat Injoy beendet/.test(x)));
r = await send(cleo, [{ id: randomUUID(), kind: "stop", at: min(5), startId: farId }]);
ok("Ende Tage später über startId allein", states(r) === "ok" && near(r.data.shifts[0].endAt, min(5), 10));

// 7. L5: die Leitung erfährt Start und Ende, auch wenn jemand früher anfängt
const soon = new Date(Date.now() + 45 * 60_000);
const local = (d, o) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin", ...o }).format(d);
const dayOf = (d) => local(d, { year: "numeric", month: "2-digit", day: "2-digit" }), hm = (d) => local(d, { hour: "2-digit", minute: "2-digit" });
if (dayOf(soon) === dayOf(new Date())) {
  const dora = await person("Doranetz"), mail = `doranetz-03-${tag}@test.local`;
  await call(dora, "POST", "/api/company", { action: "join", code: firm?.inviteCode });
  const plan = await call(chef, "POST", "/api/admin/assign", { kind: "schedule", forEmail: mail, title: "Reinigung", label: "Injoy", startTime: hm(soon), endTime: "23:59", dates: [dayOf(soon)] });
  const go = await call(dora, "POST", "/api/shifts", { label: "Injoy", geo: { ...SITE, accuracy: 10 }, stampId: randomUUID() });
  await new Promise((d) => setTimeout(d, 1500));
  const told = async () => ((await call(chef, "GET", "/api/notifications?box=inbox&limit=50")).data.notifications || []).map((x) => `${x.title} | ${x.body}`).filter((x) => x.includes("Doranetz"));
  let mine = await told();
  ok("früher angefangen: die Leitung soll es bestätigen", plan.status === 201 && go.status === 201 && mine.some((x) => /früher als geplant, bitte bei der Freigabe bestätigen/.test(x)), mine.find((x) => x.includes("begonnen")));
  await call(dora, "PATCH", "/api/shifts", { id: go.data.shift?.id, action: "stop", earlyReason: "abgeloest", geo: { ...SITE, accuracy: 10 }, stampId: randomUUID() });
  await new Promise((d) => setTimeout(d, 1500));
  mine = await told();
  ok("Ende kommt mit dem, was auffällt", mine.some((x) => /hat Injoy beendet/.test(x)), mine.find((x) => x.includes("beendet")));
}

console.log(bad ? `\n${bad} Schritte rot` : "\nAlle Schritte grün");
process.exit(bad ? 1 : 0);
