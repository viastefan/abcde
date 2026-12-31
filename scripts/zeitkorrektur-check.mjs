#!/usr/bin/env node
/**
 * Zeiten und Geld, der ganze Weg gegen einen lokalen Server: Schicht beenden, prüfen, zurückschicken, korrigieren, freigeben,
 * Protokoll, Nachtrag, Zuschläge, Verdienst, Export, unterbrochene Prüfkette.
 *   BASE=http://localhost:3113 DATA=/tmp/stundello-daten node scripts/zeitkorrektur-check.mjs
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = (process.env.BASE || "http://localhost:3113").replace(/\/$/, ""), DATA = process.env.DATA || "";
let bad = 0, n = 0;
const step = (name, ok, extra = "") => { n += 1; if (!ok) bad += 1; console.log(`${ok ? "ok    " : "FEHLT "}${name}${extra !== "" ? ` (${extra})` : ""}`); };
const call = async (cookie, method, path, body) => {
  const r = await fetch(BASE + path, { method, redirect: "manual", headers: { "Content-Type": "application/json", Origin: BASE, ...(cookie ? { Cookie: cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const type = r.headers.get("content-type") || "";
  return { status: r.status, type, head: r.headers, data: type.includes("json") ? await r.json().catch(() => ({})) : Buffer.from(await r.arrayBuffer()) };
};
const stamp = Date.now().toString(36), chefMail = `chef-10-${stamp}@test.local`, kraftMail = `kraft-10-${stamp}@test.local`, fremdMail = `fremd-10-${stamp}@test.local`;
async function person(name, email) {
  const { data } = await call("", "POST", "/api/auth/code/request", { email });
  const r = await call("", "POST", "/api/auth/register", { name, email, code: data.devCode });
  return (r.head.get("set-cookie") || "").split(";")[0];
}
const chef = await person("Petra Chefin", chefMail), kraft = await person("Volker Kraft", kraftMail), fremd = await person("Frank Fremd", fremdMail);
const firma = (await call(chef, "POST", "/api/company", { action: "create", name: "Glanz 10 GmbH" })).data.company;
await call(kraft, "POST", "/api/company", { action: "join", code: firma.inviteCode });
await call(fremd, "POST", "/api/company", { action: "create", name: "Andere GmbH" });
step("Firma mit Kraft, dazu eine fremde Firma", Boolean(firma?.id && kraft && fremd));
const site = await call(chef, "POST", "/api/sites", { name: "Büro am Stadtpark", address: "Marienplatz 1, München", cleaning: "Unterhaltsreinigung", kind: "unterhalt" });
step("Objekt angelegt", site.status < 300, `${site.status} ${site.data?.error || ""}`);

const at = (h) => new Date(Date.now() - h * 3600_000).toISOString();
async function shift(from, to, extra = {}) {
  const a = await call(kraft, "POST", "/api/shifts", { label: "Büro am Stadtpark", offlineCapture: true, clientAt: at(from), ...extra });
  const id = a.data.shift?.id;
  const b = await call(kraft, "PATCH", "/api/shifts", { id, action: "stop", offlineCapture: true, clientAt: at(to) });
  return { id, ok: a.status === 201 && b.status === 200, note: `${a.status}/${b.status} ${a.data.error || b.data.error || ""}` };
}
const eins = await shift(30, 26);
step("Schicht gestartet und beendet", eins.ok, eins.note);
const zwei = await shift(20, 17);
step("zweite Schicht", zwei.ok, zwei.note);

// Leitung sieht sie, mit Prüfung
const find = async (id) => (await call(chef, "GET", "/api/admin/times")).data.times?.find((t) => t.id === id);
let row = await find(eins.id);
step("Leitung sieht die Zeit offen, mit Prüfung", row && !row.approval && row.check?.texts?.de?.title, row?.check?.texts?.de?.title);
const single = await call(chef, "GET", `/api/admin/times?id=${eins.id}`);
step("?id= liefert genau eine, mit Zeilen", single.data.times?.length === 1 && single.data.times[0].lines?.de?.length > 0, single.data.times?.[0]?.lines?.de?.map((l) => `${l.area}:${l.level}:${l.text}`).join(" | "));
step("Kraft darf die Liste nicht sehen", (await call(kraft, "GET", "/api/admin/times")).status === 403);
step("fremde Leitung sieht nichts", ((await call(fremd, "GET", `/api/admin/times?id=${eins.id}`)).data.times || []).length === 0);
const own = await call(kraft, "GET", `/api/timesheet?shift=${eins.id}&check=1`);
step("Kraft sieht die eigene Prüfung im selben Wortlaut", JSON.stringify(own.data.check?.texts?.de?.findings) === JSON.stringify(row?.check?.texts?.de?.findings) && own.data.lines?.de?.length > 0);
step("ohne check=1 keine Prüfung mitgeschickt", !(await call(kraft, "GET", `/api/timesheet?shift=${eins.id}`)).data.check);
step("fremde Leitung kommt nicht an die Schicht", (await call(fremd, "GET", `/api/timesheet?shift=${eins.id}&email=${kraftMail}&check=1`)).status === 404);

// Korrigieren geht erst nach dem Zurückschicken
const start = row.startAt, end = row.endAt, plus = (iso, min) => new Date(Date.parse(iso) + min * 60_000).toISOString();
const fix = (body, who = kraft, id = eins.id) => call(who, "PATCH", "/api/shifts", { id, action: "fixTime", ...body });
step("offene Zeit lässt sich nicht still ändern", (await fix({ startAt: start, endAt: plus(end, -30), reason: "früher fertig" })).status === 409);
step("Zurückschicken braucht einen Satz", (await call(chef, "PATCH", "/api/admin/times", { decision: "zurueck", ids: [eins.id] })).status === 400);
step("zurückgeschickt", (await call(chef, "PATCH", "/api/admin/times", { decision: "zurueck", ids: [eins.id], comment: "Bitte Ende prüfen" })).data.decided === 1);
let mine = (await call(kraft, "GET", "/api/shifts")).data.shifts.find((s) => s.id === eins.id);
step("Kraft sieht den Hinweis der Leitung", mine.approval?.status === "zurueck" && mine.approval?.comment === "Bitte Ende prüfen");
step("Kraft bekommt die Nachricht mit Verweis", (await call(kraft, "GET", "/api/notifications")).data.notifications?.some((x) => x.kind === "time.decision" && x.ref?.id === eins.id));
step("ohne Grund nicht", (await fix({ startAt: start, endAt: plus(end, -30), reason: "" })).status === 400);
step("Ende vor Anfang nicht", (await fix({ startAt: end, endAt: start, reason: "test" })).status === 400);
step("über 16 Stunden nicht", (await fix({ startAt: plus(end, -17 * 60), endAt: end, reason: "test" })).status === 400);
step("in der Zukunft nicht", (await fix({ startAt: at(1), endAt: at(-2), reason: "test" })).status === 400);
step("Pause länger als die Zeit nicht", (await fix({ startAt: start, endAt: end, breakMinutes: 999, reason: "test" })).status === 400);
step("jemand anderes kommt nicht an die Schicht", (await fix({ startAt: start, endAt: end, reason: "test" }, chef)).status === 404);
const done = await fix({ startAt: start, endAt: plus(end, -30), breakMinutes: 15, reason: "Beenden vergessen" });
step("korrigiert", done.status === 200 && done.data.shift && !done.data.shift.approval && done.data.shift.breakMinutesFixed === 15, `${done.status} ${done.data.error || ""}`);
step("alter Stand steht an der Schicht", done.data.shift?.timeFixes?.[0]?.endAt === end && done.data.shift.timeFixes[0].asked === "Bitte Ende prüfen");
step("Anfang bleibt auf die Sekunde", done.data.shift?.startAt === start);
row = await find(eins.id);
step("liegt wieder bei der Leitung, 45 min weniger", row && !row.approval && row.netMinutes === 195 && row.before?.netMinutes === 240, `${row?.netMinutes} statt ${row?.before?.netMinutes}`);
step("als auffällig, mit vorher und Grund", row?.check?.ok === false && row.check.texts.de.findings.some((f) => f.startsWith("Zeit korrigiert, vorher")) && row.note === "Beenden vergessen", row?.check?.texts?.de?.findings?.join(" | "));
step("in allen vier Sprachen", ["de", "en", "pl", "ru"].every((l) => row.check.texts[l].findings.length === row.check.texts.de.findings.length));
step("Leitung bekommt Bescheid mit Verweis", (await call(chef, "GET", "/api/notifications")).data.notifications?.some((x) => x.kind === "correction.request" && x.ref?.id === eins.id && x.title === "Volker hat die Zeit korrigiert"));
step("zweimal korrigieren geht nicht", (await fix({ startAt: start, endAt: end, reason: "nochmal" })).status === 409);
const events = (await call(kraft, "GET", `/api/timesheet?shift=${eins.id}`)).data.events;
step("Verlauf zeigt die Korrektur", events?.some((e) => e.title.startsWith("Zeit korrigiert, vorher")));
const feed = (await call(chef, "GET", "/api/admin/protocol/feed?area=zeiten")).data;
step("Prüfkette nennt vorher und jetzt", feed.items?.some((i) => /vorher/.test(i.text) && /jetzt/.test(i.text)), feed.items?.find((i) => /vorher/.test(i.text))?.text);

// Bestätigen ohne Änderung
await call(chef, "PATCH", "/api/admin/times", { decision: "zurueck", ids: [zwei.id], comment: "Stimmt das?" });
const r2 = await find(zwei.id);
const same = await fix({ startAt: r2.startAt, endAt: r2.endAt, reason: "Stimmt so" }, kraft, zwei.id);
step("unverändert bestätigen", same.status === 200 && same.data.shift.timeFixes[0].changed === false && same.data.shift.startAt === r2.startAt);
step("steht als bestätigt da", (await find(zwei.id)).check.texts.de.findings.includes("Nach Rückfrage bestätigt"));

// Freigeben, dann gesperrt
step("Kraft gibt nichts selbst frei", (await call(kraft, "PATCH", "/api/admin/times", { decision: "freigegeben", ids: [eins.id] })).status === 403);
step("freigegeben", (await call(chef, "PATCH", "/api/admin/times", { decision: "freigegeben", ids: [eins.id, zwei.id] })).data.decided === 2);
step("doppelt freigeben sagt es", (await call(chef, "PATCH", "/api/admin/times", { decision: "freigegeben", ids: [eins.id] })).status === 409);
step("freigegeben ist gesperrt", (await fix({ startAt: start, endAt: end, reason: "nochmal" })).status === 409);
const after = (await call(chef, "GET", `/api/admin/times?id=${eins.id}`)).data.times[0];
step("Freigabe passt zum Schnappschuss, Prüfung bleibt lesbar", after.approval.status === "freigegeben" && after.approvalCheck?.ok !== false && after.lines?.de?.length > 0, JSON.stringify(after.approvalCheck));

// Protokoll je Schicht
const pdf = await call(kraft, "GET", `/api/shifts/protocol?id=${eins.id}`), pdfChef = await call(chef, "GET", `/api/shifts/protocol?id=${eins.id}&email=${kraftMail}`);
step("Protokoll als PDF für Kraft und Leitung", pdf.type.includes("pdf") && pdfChef.type.includes("pdf") && pdf.data.length > 3000, `${pdf.data.length} Byte`);
step("Protokoll nicht für Fremde", (await call(fremd, "GET", `/api/shifts/protocol?id=${eins.id}&email=${kraftMail}`)).status === 404);

// Nachtrag
const berlin = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(d);
const tag = berlin(new Date(Date.now() - 3 * 86_400_000)), heute = berlin(new Date());
const hm = (d) => d.toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
const later = new Date(Date.now() + 2 * 3600_000);
if (berlin(later) === heute) step("Nachtrag in der Zukunft nicht", (await call(kraft, "POST", "/api/corrections", { date: heute, startTime: hm(new Date(Date.now() - 3600_000)), endTime: hm(later), reason: "Test" })).status === 400);
const na = await call(kraft, "POST", "/api/corrections", { date: tag, startTime: "08:00", endTime: "12:00", breakMinutes: 0, label: "Büro am Stadtpark", reason: "Starten vergessen" });
step("Nachtrag eingereicht, wartet", na.status === 201 && na.data.outcome === "pruefung", na.data.outcome);
const liste = (await call(chef, "GET", "/api/admin/corrections")).data.corrections;
step("Leitung sieht den Nachtrag mit Gründen", liste?.[0]?.status === "ausstehend" && liste[0].check?.reasons?.length > 0, liste?.[0]?.check?.reasons?.join(" "));
step("Ablehnen braucht einen Hinweis", (await call(chef, "PATCH", "/api/admin/corrections", { id: liste[0].id, decision: "abgelehnt" })).status === 400);
step("Kraft entscheidet nicht selbst", (await call(kraft, "PATCH", "/api/admin/corrections", { id: liste[0].id, decision: "freigegeben" })).status === 403);
step("Nachtrag freigegeben", (await call(chef, "PATCH", "/api/admin/corrections", { id: liste[0].id, decision: "freigegeben" })).status === 200);
step("zweimal entscheiden geht nicht", (await call(chef, "PATCH", "/api/admin/corrections", { id: liste[0].id, decision: "freigegeben" })).status === 409);
const nb = await call(kraft, "POST", "/api/corrections", { date: tag, startTime: "14:00", endTime: "15:00", reason: "Vergessen" });
await call(chef, "PATCH", "/api/admin/corrections", { id: nb.data.correction.id, decision: "abgelehnt", note: "War frei" });
step("abgelehnt mit Hinweis, Kraft liest ihn", (await call(kraft, "GET", "/api/corrections")).data.corrections.find((c) => c.id === nb.data.correction.id)?.decisionNote === "War frei");

// Zuschläge: nur was geändert wurde, darf sich ändern
await call(chef, "PUT", "/api/admin/payroll/settings", { settings: { sundayPct: 12.5 } });
await call(chef, "PUT", "/api/admin/payroll/settings", { settings: { nightPct: 30 } });
const zu = (await call(chef, "GET", "/api/admin/payroll/settings")).data.settings;
step("Zuschläge einzeln speichern lässt die anderen stehen", zu.sundayPct === 12.5 && zu.nightPct === 30, JSON.stringify(zu));
step("Kraft ändert keine Zuschläge", (await call(kraft, "PUT", "/api/admin/payroll/settings", { settings: { nightPct: 0 } })).status === 403);

// Verdienst, Löhne, Export
const lohn = await call(kraft, "GET", "/api/wages/summary");
step("Kraft sieht nur den eigenen Verdienst", lohn.data.role === "member" && lohn.data.rows.length <= 1 && lohn.data.rows.every((r) => r.email === kraftMail));
step("Leitung sieht alle", (await call(chef, "GET", "/api/wages/summary")).data.role === "lead");
const monat = await call(kraft, "GET", "/api/wages?scope=mine");
step("eigene Lohnzeilen", monat.status === 200 && (monat.data.lines || []).every((l) => (l.email || kraftMail) === kraftMail), monat.status);
step("Kraft sieht die Löhne der Firma nicht", (await call(kraft, "GET", "/api/wages")).status === 403 || ((await call(kraft, "GET", "/api/wages")).data.lines || []).every((l) => l.email === kraftMail));
const span = `from=${berlin(new Date(Date.now() - 20 * 86_400_000))}&to=${heute}`;
step("Zählen vor dem Laden", (await call(kraft, "GET", `/api/export?${span}&count=1`)).data.count >= 3);
for (const f of ["pdf", "csv"]) { const r = await call(chef, "GET", `/api/export?${span}&who=all&format=${f}`); step(`Export Team als ${f}`, r.status === 200 && r.type.includes(f), r.type); }
step("Kraft lädt keine fremden Zeiten", (await call(kraft, "GET", `/api/export?${span}&who=all&format=csv`)).status === 403);
for (const k of ["times", "plan", "history", "all", "pay"]) { const r = await call(kraft, "GET", `/api/export/pdf?kind=${k}&${span}`); step(`PDF-Kachel ${k}`, (r.status === 200 && r.type.includes("pdf")) || (k === "pay" && r.data?.error), `${r.status} ${r.data?.error || ""}`); }
step("Tag des Teams mit Lohn", (await call(chef, "GET", `/api/timesheet?day=${berlin(new Date(start))}`)).data.rows?.some((r) => r.id === eins.id));

// Nachfragen: eine Nachricht an die Person
step("Nachfragen kommt als Nachricht an", (await call(chef, "POST", "/api/chat", { toEmail: kraftMail, body: "Zu deiner Schicht: warst du bis zum Ende da?" })).status === 201);

// Unterbrochene Prüfkette nennt den Eintrag
if (DATA) {
  const dir = join(DATA, "tmax", "protocol", firma.id);
  const files = readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith(".json") && !f.includes("head"));
  const third = files.map((f) => ({ f, e: JSON.parse(readFileSync(join(dir, f), "utf8")) })).find((x) => x.e.seq === 3);
  third.e.summary += " geändert";
  writeFileSync(join(dir, third.f), JSON.stringify(third.e));
  const kaputt = (await call(chef, "GET", "/api/admin/protocol/feed")).data.chain;
  step("unterbrochene Kette nennt den Eintrag", kaputt.valid === false && kaputt.brokenSeq === 3 && kaputt.broken === "inhalt" && Boolean(kaputt.brokenAt), JSON.stringify(kaputt));
}
console.log(bad ? `\n${bad} von ${n} Schritten fehlen` : `\nALLE ${n} SCHRITTE BESTANDEN`);
process.exit(bad ? 1 : 0);
