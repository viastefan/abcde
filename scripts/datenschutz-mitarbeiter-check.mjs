#!/usr/bin/env node
/**
 * Datenschutz zwischen Mitarbeitern (Stefan, 02.01.2027: „fremde Löhne, Urlaube und Fehlzeiten gehen mich nichts an, nur der Admin
 * hat die volle Übersicht"). Über die echte API, nur lokal. BASE und DATA (Datenordner des Servers) setzt der Aufrufer:
 *
 *   SCHIFTA_OTP_DEV_ECHO=1 SCHIFTA_RATELIMIT_MULTIPLIER=1000 SCHIFTA_DATA_BACKEND=file SCHIFTA_DATA_DIR=/tmp/ds-daten \
 *     AUTH_SECRET=<32+ Zeichen> npx next dev -p 3196
 *   BASE=http://localhost:3196 DATA=/tmp/ds-daten node scripts/datenschutz-mitarbeiter-check.mjs
 *
 *  1. Eine Kraft sieht bei Lohn, Verdienst, Abwesenheiten, Lohndaten, „Lohn und Zeiten", Stundenzettel und Nachträgen nur sich.
 *  2. Die Leitung sieht alle.
 *  3. Die Leitung in der Mitarbeitersicht (`?mine=1`) bekommt vom Server dasselbe wie eine Kraft: nichts über andere.
 *  4. Ein Konto mit alter Rolle „lead", das hier nur mitarbeitet, ist keine Leitung (vorher reichte bei Abwesenheiten und
 *     Nachträgen die Rolle allein).
 *  5. Eine fremde Firma sieht nichts.
 *  6. Auszahlung: offen, fällig, ausgezahlt; Anfrage nur für sich, nur wenn fällig, höchstens einmal am Tag; „alle gezahlt" nur Leitung.
 *  7. Schaden melden: nur die Leitung, mit fertiger Meldung.
 *  8. Blatt des Tages im Stundenzettel: die eigene Schicht, die Leitung auch die ihres Teams, Fremde nie.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = (process.env.BASE || "").replace(/\/$/, ""), DATA = process.env.DATA || process.env.E2E_DATA_DIR || "";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(BASE)) { console.error("Nur gegen einen lokalen Server (BASE)."); process.exit(2); }
if (!DATA) { console.error("DATA (Datenordner des Servers) fehlt."); process.exit(2); }
const stamp = Date.now().toString(36);
let bad = 0, good = 0;
const ok = (name, yes, extra = "") => { yes ? good++ : bad++; console.log(`${yes ? "PASS" : "FAIL"}  ${name}${extra !== "" && !yes ? `  (${String(extra).slice(0, 600)})` : ""}`); };
const teil = (t) => console.log(`\n— ${t}`);

async function call(who, method, path, body) {
  const res = await fetch(`${BASE}/api/${path}`, { method, redirect: "manual", headers: { "Content-Type": "application/json", ...(who?.cookie ? { Cookie: who.cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  const set = (res.headers.get("set-cookie") || "").split(";")[0];
  if (who && set && set.split("=")[1]) who.cookie = set;
  let d = {}; try { d = JSON.parse(text) || {}; } catch { /* Datei oder Seite */ }
  return { status: res.status, d, text };
}
async function person(key, name) {
  const email = `${key}-ds-${stamp}@test.local`, code = (await call(null, "POST", "auth/code/request", { email })).d.devCode;
  const p = { email, name, cookie: "" };
  const r = await call(p, "POST", "auth/register", { name, email, code });
  if (r.status !== 200) throw new Error(`Registrieren ${key}: ${r.status} ${r.text.slice(0, 200)}`);
  if (!existsSync(join(DATA, "tmax/users", `${encodeURIComponent(email)}.json`))) { console.error(`${BASE} schreibt nicht nach ${DATA}: falscher Server.`); process.exit(2); }
  return p;
}
const enc = (v) => encodeURIComponent(v);
const file = (p) => join(DATA, "tmax", p);
const read = (p) => JSON.parse(readFileSync(file(p), "utf8"));
const write = (p, v) => writeFileSync(file(p), JSON.stringify(v));
const day = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(d), today = day(new Date()), month = today.slice(0, 7);
const [yy, mm] = month.split("-").map(Number), prev = mm === 1 ? `${yy - 1}-12` : `${yy}-${String(mm - 1).padStart(2, "0")}`;
/** Enthält die Antwort nichts von diesen Wörtern? */
const ohne = (text, words) => words.filter((w) => text.toLowerCase().includes(String(w).toLowerCase()));

/* ── Aufbau ── */
teil("Aufbau");
const chef = await person("chef", "Carla Chefin"), lena = await person("lena", "Lena Lehmgrube"), tom = await person("tom", "Tom Tannhofer"), rolf = await person("rolf", "Rolf Rollenrest");
const chefB = await person("chefb", "Bernd Beispielchef");
const A = (await call(chef, "POST", "company", { action: "create", name: "DS Glanz" })).d.company, B = (await call(chefB, "POST", "company", { action: "create", name: "DS Fremd" })).d.company;
ok("Zwei Firmen angelegt", A?.id && B?.id && A.id !== B.id);
for (const c of [A, B]) write(`companies/${c.id}.json`, { ...read(`companies/${c.id}.json`), tarif: "ultra" });
for (const p of [lena, tom, rolf]) await call(p, "POST", "company", { action: "join", code: A.inviteCode });
await call(chef, "POST", "company", { action: "site.add", lat: 48.54, lng: 12.15, name: "DS Haus", street: "Offene Str. 1", zip: "84028", city: "Landshut" });
// Löhne: verschieden und unverwechselbar.
const lohnLena = await call(chef, "POST", "employment", { email: lena.email, hourlyRate: 15.55, kind: "Teilzeit", mode: "manuell" });
const lohnTom = await call(chef, "POST", "employment", { email: tom.email, hourlyRate: 47.11, kind: "Teilzeit", mode: "manuell" });
ok("Löhne hinterlegt", lohnLena.status === 200 && lohnTom.status === 200, `${lohnLena.status} ${lohnLena.text.slice(0, 120)} / ${lohnTom.status}`);

// Ohne geplanten Einsatz startet eine Kraft nicht (Regel vom 02.01.2027): je Person zwei Einsätze heute.
for (const p of [lena, tom]) for (const [a, b] of [["00:05", "11:55"], ["12:05", "23:55"]]) {
  const r = await call(chef, "POST", "admin/assign", { kind: "schedule", forEmail: p.email, dates: [today], startTime: a, endTime: b, title: "DS Haus", label: "DS Haus" });
  if (r.status !== 200 && r.status !== 201) throw new Error(`Einsatz planen: ${r.status} ${r.text.slice(0, 200)}`);
}

/** Eine fertige, freigegebene Schicht von drei Stunden an einem Tag. */
async function schicht(who, tag, stunde) {
  const r = await call(who, "POST", "shifts", { label: "DS Haus", geo: { lat: 48.54, lng: 12.15, accuracy: 10 } }), s = r.d.shift;
  if (!s) throw new Error(`Schicht starten (${who.name}): ${r.status} ${r.text.slice(0, 300)}`);
  await call(who, "PATCH", "shifts", { id: s.id, action: "stop" });
  const p = `shifts/${enc(who.email)}/${s.id}.json`, alt = read(p);
  const start = new Date(`${tag}T${String(stunde).padStart(2, "0")}:00:00Z`), ende = new Date(start.getTime() + 3 * 3_600_000);
  const { startGeo, endGeo, ...rest } = alt;
  void startGeo; void endGeo;
  write(p, { ...rest, startAt: start.toISOString(), endAt: ende.toISOString(), createdAt: start.toISOString() });
  return s.id;
}
// Heute früh (UTC 02 bis 05 Uhr liegt immer heute in Berlin) und im Vormonat am 10.
const lenaHeute = await schicht(lena, today, 2), tomHeute = await schicht(tom, today, 2);
const lenaAlt = await schicht(lena, `${prev}-10`, 8), tomAlt = await schicht(tom, `${prev}-10`, 8);
const frei = await call(chef, "PATCH", "admin/times", { decision: "freigegeben", ids: [lenaHeute, tomHeute, lenaAlt, tomAlt] });
ok("Zeiten freigegeben", frei.status === 200, `${frei.status} ${frei.text.slice(0, 200)}`);

await call(tom, "POST", "absences", { kind: "krank", from: today, to: today, note: "GEHEIMKRANK Rücken" });
await call(tom, "POST", "absences", { kind: "urlaub", from: `${yy + 1}-03-02`, to: `${yy + 1}-03-06`, note: "GEHEIMURLAUB Mallorca" });
await call(lena, "POST", "absences", { kind: "urlaub", from: `${yy + 1}-04-06`, to: `${yy + 1}-04-08`, note: "Lenas Urlaub" });
await call(chef, "PATCH", "absences", { action: "vacationDays", email: tom.email, days: 31 });
await call(tom, "POST", "staff", { action: "save", birth: "1988-03-04", street: "Tomgasse 7", zip: "84028", city: "Tomstadt", healthKind: "gesetzlich", healthName: "Tomkasse" });
await call(lena, "POST", "staff", { action: "save", birth: "1992-06-07", street: "Lenaweg 3", zip: "84028", city: "Lenastadt", healthKind: "gesetzlich", healthName: "Lenakasse" });
{
  const gestern = day(new Date(Date.now() - 86_400_000));
  const r = await call(tom, "POST", "corrections", { date: gestern, startTime: "18:00", endTime: "19:00", breakMinutes: 0, label: "DS Haus", reason: "GEHEIMNACHTRAG vergessen" });
  ok("Tom trägt eine Zeit nach", r.status === 200 || r.status === 201, `${r.status} ${r.text.slice(0, 200)}`);
}
// Rolf trägt noch die Rolle „lead" aus einer früheren Firma, ist hier aber einfache Kraft.
{ const p = `users/${enc(rolf.email)}.json`, u = read(p); write(p, { ...u, role: "lead" }); }

const FREMD = [tom.email, "Tannhofer", "47.11", "47,11", "GEHEIMKRANK", "GEHEIMURLAUB", "GEHEIMNACHTRAG", "Tomstadt", "Tomkasse", "Tomgasse", rolf.email, "Rollenrest"];
const lese = ["wages/summary", "wages", `wages?month=${month}`, `wages?month=${prev}`, "absences", "staff", "protection", `timesheet?day=${today}`, `timesheet?from=${prev}-01&to=${prev}-28`, "corrections"];

/* ── 1. Eine Kraft sieht nur sich ── */
teil("1. Eine Kraft sieht nur sich");
for (const path of lese) {
  const r = await call(lena, "GET", path), da = ohne(r.text, FREMD);
  ok(`Lena, ${path}: nichts über andere`, r.status === 200 && da.length === 0, `${r.status} gefunden: ${da.join(", ")}`);
}
{
  const s = (await call(lena, "GET", "wages/summary")).d;
  ok("Verdienst: Rolle member, genau die eigene Zeile", s.role === "member" && s.rows?.length === 1 && s.rows[0].email === lena.email, JSON.stringify(s).slice(0, 300));
  // Grundlohn ohne Zuschläge: die Schicht liegt nachts, der Zuschlag kommt obendrauf.
  ok("Verdienst: der eigene Grundlohn stimmt (3 Std. × 15,55 €)", Math.abs((s.rows?.[0]?.baseAmount ?? 0) - 46.65) < 0.02, s.rows?.[0]?.baseAmount);
  const a = (await call(lena, "GET", "absences")).d;
  ok("Abwesenheiten: nur die eigene, keine Konten des Teams", a.absences?.length === 1 && a.absences[0].userEmail === lena.email && (a.balances || []).length === 0 && a.me?.role === "member", JSON.stringify(a).slice(0, 300));
  const st = (await call(lena, "GET", "staff")).d;
  ok("Lohndaten: Rolle member, keine Liste, keine Versicherungen der Firma", st.role === "member" && !st.people && !st.firm && st.me?.form?.city === "Lenastadt");
  const p = (await call(lena, "GET", "protection")).d;
  ok("Lohn und Zeiten: Rolle member, keine Personen", p.role === "member" && !p.people && !p.asks);
  const t = (await call(lena, "GET", `timesheet?day=${today}`)).d;
  ok("Stundenzettel: nur eigene Zeilen", t.lead === false && t.rows?.length >= 1 && t.rows.every((r) => r.email === lena.email));
  const c = (await call(lena, "GET", "corrections")).d;
  ok("Nachträge: nur eigene", (c.corrections || []).every((x) => x.userEmail === lena.email));
  // Vorschau eines Urlaubs in Toms Zeitraum: wie viele andere fehlen, verrät in einem kleinen Team, wer Urlaub hat.
  const v = (await call(lena, "GET", `absences?kind=urlaub&from=${yy + 1}-03-02&to=${yy + 1}-03-06`)).d.preview;
  ok("Urlaubs-Vorschau: keine Zahl, wie viele andere fehlen", Boolean(v) && v.days > 0 && !("othersOff" in v), JSON.stringify(v));
}
for (const [name, method, path, body] of [
  ["Lohndaten einer anderen Person öffnen", "GET", `staff?email=${enc(tom.email)}`],
  ["Tabelle fürs Lohnbüro", "GET", "staff/export"],
  ["Schadenmeldungen lesen", "GET", "staff?claims=1"],
  ["Alle erinnern", "POST", "staff", { action: "remind" }],
  ["Schaden anlegen", "POST", "staff", { action: "claim", kind: "glas", what: "Scheibe kaputt", day: today }],
  ["Lohn freigeben", "POST", "wages", { action: "approve", month, email: tom.email }],
  ["Lohn als gezahlt vermerken", "POST", "wages", { action: "pay", month, email: tom.email }],
  ["Alle Löhne als gezahlt vermerken", "POST", "wages", { action: "payAll", month }],
  ["Anfrage beantworten", "POST", "wages", { action: "answer", month: prev, email: tom.email, text: "kommt" }],
  ["Urlaub entscheiden", "PATCH", "absences", { action: "decide", id: "x", decision: "genehmigt" }],
  ["Urlaubstage setzen", "PATCH", "absences", { action: "vacationDays", email: tom.email, days: 5 }],
  ["Krankenschein-Regel setzen", "PATCH", "absences", { action: "sickNote", fromDay: 1 }],
  ["Zeiten des Teams", "GET", "admin/times"],
]) {
  const r = await call(lena, method, path, body);
  ok(`Lena darf nicht: ${name}`, [403, 404].includes(r.status) && ohne(r.text, FREMD).length === 0, `${r.status} ${r.text.slice(0, 160)}`);
}
{
  const r = await call(lena, "GET", `timesheet?shift=${tomHeute}&email=${enc(tom.email)}&row=1&check=1`);
  ok("Lena öffnet Toms Schicht nicht (404)", r.status === 404, r.status);
  const e = await call(lena, "GET", `wages/pdf?email=${enc(tom.email)}&month=${month}`);
  ok("Lena lädt Toms Lohnzettel nicht", e.status === 403, e.status);
}

/* ── 2. Die Leitung sieht alle ── */
teil("2. Die Leitung sieht alle");
{
  const s = (await call(chef, "GET", "wages/summary")).d, mails = (s.rows || []).map((r) => r.email);
  ok("Verdienst: Rolle lead, Lena und Tom dabei", s.role === "lead" && mails.includes(lena.email) && mails.includes(tom.email));
  ok("Verdienst: Toms Grundlohn stimmt (3 Std. × 47,11 €)", Math.abs((s.rows.find((r) => r.email === tom.email)?.baseAmount ?? 0) - 141.33) < 0.02);
  const a = (await call(chef, "GET", "absences")).d;
  ok("Abwesenheiten: alle drei, Konten des Teams", a.absences?.length === 3 && (a.balances || []).length >= 3 && a.me?.role === "lead", `${a.absences?.length} ${a.balances?.length}`);
  const st = (await call(chef, "GET", "staff")).d;
  ok("Lohndaten: Liste des Teams", st.role === "lead" && (st.people || []).some((p) => p.email === tom.email) && Boolean(st.firm));
  ok("Lohndaten einer Person öffnen", (await call(chef, "GET", `staff?email=${enc(tom.email)}`)).d.person?.form?.city === "Tomstadt");
  const p = (await call(chef, "GET", "protection")).d;
  ok("Lohn und Zeiten: Personen mit Satz", p.role === "lead" && (p.people || []).some((x) => x.email === tom.email && x.terms?.rate === 47.11));
  const t = (await call(chef, "GET", `timesheet?day=${today}`)).d, who = new Set((t.rows || []).map((r) => r.email));
  ok("Stundenzettel: Zeilen von Lena und Tom, mit Lohn", t.lead === true && who.has(lena.email) && who.has(tom.email) && t.rows.every((r) => r.wage > 0));
  const c = (await call(chef, "GET", "corrections")).d;
  ok("Nachträge: auch Toms", (c.corrections || []).some((x) => x.userEmail === tom.email));
  await call(chef, "PATCH", "absences", { action: "decide", id: a.absences.find((x) => x.userEmail === tom.email && x.kind === "urlaub").id, decision: "genehmigt" });
  const v = (await call(chef, "GET", `absences?kind=urlaub&from=${yy + 1}-03-02&to=${yy + 1}-03-06`)).d.preview;
  ok("Urlaubs-Vorschau der Leitung: 1 Person fehlt auch", v?.othersOff === 1, JSON.stringify(v));
  ok("Dieselbe Vorschau in der Mitarbeitersicht: ohne die Zahl", !("othersOff" in ((await call(chef, "GET", `absences?kind=urlaub&from=${yy + 1}-03-02&to=${yy + 1}-03-06&mine=1`)).d.preview || {})));
}

/* ── 3. Leitung in der Mitarbeitersicht ── */
teil("3. Leitung in der Mitarbeitersicht (?mine=1)");
const ALLE = [...FREMD, lena.email, "Lehmgrube", "15.55", "Lenastadt", "Lenakasse", "Lenas Urlaub"];
for (const path of ["wages/summary?mine=1", "wages?scope=mine", "wages?mine=1", "absences?mine=1", "staff?mine=1", "protection?mine=1", `timesheet?day=${today}&mine=1`, `timesheet?from=${prev}-01&to=${prev}-28&mine=1`, "corrections?mine=1"]) {
  const r = await call(chef, "GET", path), da = ohne(r.text, ALLE);
  ok(`Chefin, ${path}: nichts über andere`, r.status === 200 && da.length === 0, `${r.status} gefunden: ${da.join(", ")}`);
}
{
  ok("Verdienst: Rolle member", (await call(chef, "GET", "wages/summary?mine=1")).d.role === "member");
  const a = (await call(chef, "GET", "absences?mine=1")).d;
  ok("Abwesenheiten: leer, keine Konten des Teams", (a.absences || []).length === 0 && (a.balances || []).length === 0 && a.me?.role === "member");
  const st = (await call(chef, "GET", "staff?mine=1")).d;
  ok("Lohndaten: Rolle member, keine Liste", st.role === "member" && !st.people && !st.firm);
  ok("Schadenmeldungen in der Mitarbeitersicht gesperrt", (await call(chef, "GET", "staff?claims=1&mine=1")).status === 403);
  ok("Lohn und Zeiten: Rolle member", (await call(chef, "GET", "protection?mine=1")).d.role === "member");
}

/* ── 4. Rolle „lead" ohne Leitung ── */
teil("4. Alte Rolle „lead“, hier nur Kraft");
for (const path of ["absences", "corrections", "wages/summary", "wages", "staff", "protection", `timesheet?day=${today}`]) {
  const r = await call(rolf, "GET", path), da = ohne(r.text, [...FREMD.filter((w) => w !== rolf.email && w !== "Rollenrest"), lena.email, "Lehmgrube", "Lenas Urlaub"]);
  ok(`Rolf, ${path}: nichts über andere`, r.status === 200 && da.length === 0, `${r.status} gefunden: ${da.join(", ")}`);
}
{
  const a = (await call(rolf, "GET", "absences")).d;
  ok("Rolf gilt bei Abwesenheiten nicht als Leitung", a.me?.role === "member" && (a.balances || []).length === 0 && (a.absences || []).length === 0);
  const tomsUrlaub = (await call(chef, "GET", "absences")).d.absences.find((x) => x.userEmail === lena.email && x.kind === "urlaub");
  ok("Rolf entscheidet keinen Urlaub (403)", (await call(rolf, "PATCH", "absences", { action: "decide", id: tomsUrlaub.id, decision: "abgelehnt" })).status === 403);
  ok("Rolf setzt keine Urlaubstage (403)", (await call(rolf, "PATCH", "absences", { action: "vacationDays", email: tom.email, days: 1 })).status === 403);
  ok("Rolf setzt keine Krankenschein-Regel (403)", (await call(rolf, "PATCH", "absences", { action: "sickNote", fromDay: 1 })).status === 403);
  ok("Lenas Urlaub ist unverändert offen", (await call(chef, "GET", "absences")).d.absences.find((x) => x.id === tomsUrlaub.id)?.status === "beantragt");
}

/* ── 5. Fremde Firma ── */
teil("5. Fremde Firma");
for (const path of [...lese, `staff?email=${enc(tom.email)}`, `timesheet?shift=${tomHeute}&email=${enc(tom.email)}&row=1`, `wages/pdf?email=${enc(tom.email)}&month=${month}`, "staff?claims=1"]) {
  const r = await call(chefB, "GET", path), da = ohne(r.text, ALLE);
  ok(`Fremde Leitung, ${path}: nichts aus Firma A`, da.length === 0, `${r.status} gefunden: ${da.join(", ")}`);
}

/* ── 6. Auszahlung ── */
teil("6. Auszahlung: offen, fällig, ausgezahlt, Anfrage");
{
  const mine = (await call(lena, "GET", "wages?scope=mine")).d.lines || [], jetzt = mine.find((l) => l.month === month), alt = mine.find((l) => l.month === prev);
  ok("Laufender Monat ist offen", jetzt?.pay?.state === "offen", JSON.stringify(jetzt?.pay));
  ok("Vormonat ist fällig, mit Zahltag am 15.", alt?.pay?.state === "faellig" && alt.pay.dueOn === `${month}-15`, JSON.stringify(alt?.pay));
  ok("Nachfragen im laufenden Monat geht nicht (409)", (await call(lena, "POST", "wages", { action: "ask", month, text: "Wo bleibt es?" })).status === 409);
  const fr = await call(lena, "POST", "wages", { action: "ask", month: prev, text: "Ist die Überweisung schon raus?" });
  ok("Nachfragen für den fälligen Vormonat geht", fr.status === 200 && fr.d.ask?.count === 1 && fr.d.pay?.ask?.text?.includes("Überweisung"), `${fr.status} ${fr.text.slice(0, 200)}`);
  ok("Zweimal am selben Tag geht nicht (409)", (await call(lena, "POST", "wages", { action: "ask", month: prev, text: "Und jetzt?" })).status === 409);
  ok("Die Chefin fragt sich nicht selbst (400)", (await call(chef, "POST", "wages", { action: "ask", month: prev })).status === 400);
  const lead = (await call(chef, "GET", `wages?month=${prev}`)).d.lines || [];
  ok("Die Leitung sieht die Anfrage an Lenas Zeile, nicht an Toms", Boolean(lead.find((l) => l.email === lena.email)?.pay?.ask) && !lead.find((l) => l.email === tom.email)?.pay?.ask);
  ok("Tom sieht Lenas Anfrage nicht", ohne((await call(tom, "GET", "wages?scope=mine")).text, ["Überweisung schon raus", lena.email]).length === 0);
  const post = (await call(chef, "GET", "notifications?box=inbox&limit=50")).d.notifications || [], hin = post.find((n) => (n.title || "").includes("fragt nach dem Lohn"));
  ok("Die Leitung bekommt Bescheid, ohne Betrag und ohne Wortlaut", Boolean(hin) && ohne(`${hin?.title} ${hin?.body}`, ["46", "15,55", "Überweisung schon raus", "€"]).length === 0, JSON.stringify(hin));
  ok("Unter „Lohn und Zeiten“ steht die Anfrage bei der Leitung", ((await call(chef, "GET", "protection")).d.asks || []).some((a) => a.email === lena.email && a.month === prev));
  const antw = await call(chef, "POST", "wages", { action: "answer", month: prev, email: lena.email, text: "Geht am Freitag raus." });
  ok("Die Leitung antwortet", antw.status === 200 && antw.d.ask?.answer?.text === "Geht am Freitag raus.");
  ok("Lena sieht die Antwort", (await call(lena, "GET", "wages?scope=mine")).d.lines.find((l) => l.month === prev)?.pay?.ask?.answer?.byName === "Carla Chefin");
  const alle = await call(chef, "POST", "wages", { action: "payAll", month: prev, method: "ueberweisung" });
  ok("Alle als gezahlt vermerken: Lena und Tom", alle.status === 200 && alle.d.paid === 2, `${alle.status} ${alle.text.slice(0, 240)}`);
  const nach = (await call(lena, "GET", "wages?scope=mine")).d.lines.find((l) => l.month === prev);
  ok("Bei Lena steht ausgezahlt, die Anfrage ist erledigt", nach?.pay?.state === "ausgezahlt" && Boolean(nach.pay.paidAt) && Boolean(nach.pay.ask?.closedAt), JSON.stringify(nach?.pay));
  ok("Nach der Auszahlung fragt niemand mehr (409)", (await call(lena, "POST", "wages", { action: "ask", month: prev })).status === 409);
  ok("Ein zweites „alle gezahlt“ vermerkt niemanden doppelt", (await call(chef, "POST", "wages", { action: "payAll", month: prev })).d.paid === 0);
  const da = (await call(lena, "GET", "notifications?box=inbox&limit=50")).d.notifications || [];
  ok("Lena bekommt „Dein Lohn ist da“ ohne Betrag", da.some((n) => n.title === "Dein Lohn ist da" && !/\d+[,.]\d\d/.test(n.body || "")));
}

/* ── 7. Schaden melden ── */
teil("7. Schaden der Versicherung melden");
{
  await call(chef, "POST", "staff", { action: "policy", kind: "haftpflicht", name: "Muster Versicherung AG", number: "HV-4711" });
  const ohneText = await call(chef, "POST", "staff", { action: "claim", kind: "glas", what: "", day: today });
  ok("Ohne Beschreibung geht es nicht (400)", ohneText.status === 400);
  ok("Ein Schadentag in der Zukunft geht nicht (400)", (await call(chef, "POST", "staff", { action: "claim", kind: "glas", what: "Scheibe gesprungen", day: `${yy + 1}-12-31` })).status === 400);
  const neu = await call(chef, "POST", "staff", { action: "claim", kind: "glas", what: "Beim Fensterputzen ist die Scheibe der Eingangstür gesprungen.", day: today, time: "09:30", site: "DS Haus", where: "Eingang", harmed: "DS Haus GmbH", amount: "450,00", insurer: "Muster Versicherung AG", policyNumber: "HV-4711", photos: 2 });
  ok("Vorgang angelegt, Stand Entwurf", neu.status === 200 && neu.d.claim?.status === "entwurf" && neu.d.claims?.length === 1, `${neu.status} ${neu.text.slice(0, 200)}`);
  const text = neu.d.report || "";
  ok("Die fertige Meldung nennt alles Nötige", ["Schadenmeldung", "DS Glanz", "Muster Versicherung AG", "HV-4711", "Glasschaden", "09:30 Uhr", "DS Haus, Eingang", "450,00", "2 Fotos liegen bei", "Scheibe der Eingangstür"].every((w) => text.includes(w)), text);
  const raus = await call(chef, "POST", "staff", { action: "claimState", id: neu.d.claim.id, status: "gemeldet", note: "Per Mail an die Versicherung", claimNumber: "S-2027-001" });
  ok("Stand „gemeldet“ mit Schadennummer und Verlauf", raus.d.claim?.status === "gemeldet" && raus.d.claim.claimNumber === "S-2027-001" && raus.d.claim.history.length === 2 && raus.d.report.includes("S-2027-001"));
  ok("Die Leitung liest den Vorgang wieder", (await call(chef, "GET", `staff?claim=${neu.d.claim.id}`)).d.claim?.what?.includes("Scheibe"));
  ok("Lena liest keine Schadenmeldungen (403)", (await call(lena, "GET", `staff?claim=${neu.d.claim.id}`)).status === 403);
  ok("Die fremde Leitung findet den Vorgang nicht (404)", (await call(chefB, "GET", `staff?claim=${neu.d.claim.id}`)).status === 404);
  await call(chef, "POST", "staff", { action: "claimState", id: neu.d.claim.id, status: "reguliert" });
  ok("Abgeschlossen bleibt, wie es ist (409)", (await call(chef, "POST", "staff", { action: "claim", id: neu.d.claim.id, kind: "glas", what: "Nachträglich geändert", day: today })).status === 409);
}

/* ── 8. Blatt des Tages ── */
teil("8. Blatt des Tages im Stundenzettel");
{
  const eig = (await call(lena, "GET", `timesheet?shift=${lenaHeute}&row=1&check=1`)).d;
  ok("Lena: eigene Schicht mit Zeile, Lohn und Freigabe", eig.row?.minutes === 180 && eig.row.rate === 15.55 && eig.row.wage === 46.65 && eig.row.approval?.status === "freigegeben" && Array.isArray(eig.events), JSON.stringify(eig.row));
  const lead = (await call(chef, "GET", `timesheet?shift=${tomHeute}&email=${enc(tom.email)}&row=1`)).d;
  ok("Leitung: Toms Schicht mit Zeile", lead.row?.email === tom.email && lead.row.wage === 141.33, JSON.stringify(lead.row));
  ok("Fremde Leitung: 404", (await call(chefB, "GET", `timesheet?shift=${tomHeute}&email=${enc(tom.email)}&row=1`)).status === 404);
}

console.log(`\n${good} bestanden, ${bad} fehlgeschlagen`);
process.exit(bad ? 1 : 0);
