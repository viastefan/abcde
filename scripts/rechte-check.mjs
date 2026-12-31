#!/usr/bin/env node
/**
 * Rechte und Unterlagen (31.12.2026), über die echte API, nur lokal. BASE und DATA (Datenordner des Servers) setzt der Aufrufer,
 * mit CRON_SECRET=pruefung prüft es auch die Erinnerung im Hintergrund-Lauf.
 *
 *  1. Prüfkette: Pause, Fotos, Notizen, Fahrzeit, Abschluss, Nachtrag stehen darin; wer am Datensatz vorbei ändert, fällt auf.
 *  2. Rechnung: nur freigegebene Zeiten, eine Korrektur ersetzt ihr Original.
 *  3. Exporte tragen eine Prüf-ID, die es in der Kette wirklich gibt.
 *  4. Rechte: ALLE Abrufe unter src/app/api (aus dem Ordner gelesen, neue sind von selbst dabei) als Fremder, Auftraggeber, Kollegin, zweite Firma.
 *  5. Firmenwechsel: Die neue Firma sieht nichts von der alten, die alte behält ihre Unterlagen.
 *  6. Löschen: Eigenes verschwindet ganz (auch Bilder), Firmen-Unterlagen und verschickte Rechnungen bleiben, Inhaber-Antrag meldet sich beim Betreiber.
 */
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = (process.env.BASE || "").replace(/\/$/, ""), DATA = process.env.DATA || process.env.E2E_DATA_DIR || "";
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:|$)/.test(BASE)) { console.error("Nur gegen einen lokalen Server (BASE)."); process.exit(2); }
if (!DATA) { console.error("DATA (Datenordner des Servers) fehlt."); process.exit(2); }
const API = join(dirname(fileURLToPath(import.meta.url)), "../src/app/api");
const stamp = Date.now().toString(36), PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
let bad = 0, good = 0;
const ok = (name, yes, extra = "") => { yes ? good++ : bad++; console.log(`${yes ? "PASS" : "FAIL"}  ${name}${extra !== "" && !yes ? `  (${String(extra).slice(0, 700)})` : ""}`); };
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
  const email = `${key}-18-${stamp}@test.local`, code = (await call(null, "POST", "auth/code/request", { email })).d.devCode;
  const p = { email, name, cookie: "" };
  const r = await call(p, "POST", "auth/register", { name, email, code });
  if (r.status !== 200) throw new Error(`Registrieren ${key}: ${r.status} ${r.text.slice(0, 200)}`);
  // Prüft der Lauf wirklich den eigenen Server? Sonst liegt das Konto nicht im eigenen Datenordner (31.12.2026: ein fremder Server hing am Anschluss).
  if (!existsSync(join(DATA, "tmax/users", `${encodeURIComponent(email)}.json`))) { console.error(`${BASE} schreibt nicht nach ${DATA}: falscher Server.`); process.exit(2); }
  return p;
}
const enc = (v) => encodeURIComponent(v);
const file = (p) => join(DATA, "tmax", p);
const read = (p) => JSON.parse(readFileSync(file(p), "utf8"));
const write = (p, v) => writeFileSync(file(p), JSON.stringify(v));
const count = (p) => { const walk = (d) => (existsSync(d) ? readdirSync(d).reduce((n, f) => { const x = join(d, f); return n + (statSync(x).isDirectory() ? walk(x) : 1); }, 0) : 0); return walk(file(p)); };
const mails = (to) => readdirSync(file("mailqueue")).filter((f) => f.endsWith(".json")).map((f) => read(`mailqueue/${f}`)).filter((m) => m.to === to);
const day = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(d), today = day(new Date()), month = today.slice(0, 7);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const bildPfad = (u) => String(u || "").replace(/^\/api\//, "");

/* ── Aufbau ── */
teil("Aufbau");
const chef = await person("chef", "Carla Chefin"), lena = await person("lena", "Lena Lehmgrube"), tom = await person("tom", "Tom Tannhofer"), kunde = await person("kunde", "Kurt Kundmann");
const chefB = await person("chefb", "Bernd Beispielchef"), kraftB = await person("kraftb", "Bea Beckstein"), solo = await person("solo", "Sven Solist");
const A = (await call(chef, "POST", "company", { action: "create", name: "R18 Glanz" })).d.company, B = (await call(chefB, "POST", "company", { action: "create", name: "R18 Fremd" })).d.company;
ok("Zwei Firmen angelegt", A?.id && B?.id && A.id !== B.id);
for (const c of [A, B]) write(`companies/${c.id}.json`, { ...read(`companies/${c.id}.json`), tarif: "ultra" });
for (const [p, c] of [[lena, A], [tom, A], [kraftB, B]]) await call(p, "POST", "company", { action: "join", code: c.inviteCode });
for (const name of ["R18 Kundenhaus", "R18 Geheimhaus"]) await call(chef, "POST", "company", { action: "site.add", lat: 48.54, lng: 12.15, name, street: name === "R18 Geheimhaus" ? "Geheimgasse 9" : "Offene Str. 1", zip: "84028", city: "Landshut" });
await call(chefB, "POST", "company", { action: "site.add", lat: 48.54, lng: 12.15, name: "R18 Haus B" });
const kl = (await call(chef, "POST", "company", { action: "invite", email: kunde.email, client: true })).d;
if (kl.token) await call(kunde, "POST", `invite/${kl.token}`);
const sites = (await call(chef, "GET", "company")).d.company?.sites || [], haus = sites.find((s) => s.name === "R18 Kundenhaus"), geheim = sites.find((s) => s.name === "R18 Geheimhaus");
await call(chef, "POST", "company", { action: "site.client", siteId: haus?.id, clientEmail: kunde.email });
const rolle = async (p) => { const d = (await call(p, "GET", "company")).d; return `${d.company?.name || "-"}:${d.isOwner ? "inhaber" : d.myMemberRole || "-"}`; };
ok("Rollen stimmen", (await rolle(lena)) === "R18 Glanz:worker" && (await rolle(kunde)) === "R18 Glanz:client" && (await rolle(kraftB)) === "R18 Fremd:worker", `${await rolle(lena)} ${await rolle(kunde)} ${await rolle(kraftB)}`);

/* ── 1. Prüfkette ── */
teil("Prüfkette");
const chain = async () => (await call(chef, "GET", `admin/protocol?month=${month}`)).d;
const kette = () => readdirSync(file(`protocol/${A.id}`)).filter((f) => f !== "head.json").sort().map((f) => read(`protocol/${A.id}/${f}`));
const kinds = (id) => kette().filter((e) => e.refId === id);
const gestartet = await call(lena, "POST", "shifts", { label: "R18 Kundenhaus", geo: { lat: 48.54, lng: 12.15, accuracy: 10 } }), shift = gestartet.d.shift;
if (!shift) throw new Error(`Schicht startet nicht: ${gestartet.text}`);
const act = (who, action, more = {}) => call(who, "PATCH", "shifts", { id: shift.id, action, ...more });
await act(lena, "pause"); await wait(1100); await act(lena, "resume");
const story = (await act(lena, "addStory", { photo: PNG, note: "R18-NOTIZ-VERTRAULICH" })).d.shift.story[0];
const zwei = (await act(lena, "addStory", { note: "zweite Notiz" })).d.shift.story[1];
await act(lena, "removeStory", { momentId: zwei.id });
await act(lena, "driveStart"); await wait(1100); await act(lena, "driveStop");
const stop = await act(lena, "stop", { closeout: { condition: "normal" } });
ok("Schicht läuft durch und trägt ein Prüfzeichen", stop.status === 200 && stop.d.seal?.no > 0, stop.text);
await act(lena, "closeout", { closeout: { condition: "stark", note: "viel Staub" } });
await act(lena, "edit", { note: "erste Fassung" }); await act(lena, "edit", { note: "zweite Fassung", label: "R18 Geheimhaus" }); await act(lena, "edit", { label: "R18 Kundenhaus" });
// Fahrzeit nachtragen: die Schicht dafür in der Ablage auf gestern legen, wie eine echte vom Vortag (vier Stunden, eine Pause).
const heute = file(`shifts/${enc(lena.email)}/${shift.id}.json`), alt = JSON.parse(readFileSync(heute, "utf8"));
const g = new Date(Date.now() - 26 * 3600_000), at = (min) => new Date(g.getTime() + min * 60_000).toISOString();
writeFileSync(heute, JSON.stringify({ ...alt, startAt: at(0), endAt: at(240), breaks: [{ ...alt.breaks[0], startAt: at(60), endAt: at(90) }], drives: [] }));
let row = (await chain()).shifts?.find((s) => s.id === shift.id);
ok("Wer am Datensatz vorbei ändert, fällt auf (Kette passt nicht mehr zur Schicht)", row?.chainCheck === "abweichung", row?.chainCheck);
const drive = await act(lena, "addDrive", { startAt: at(120), endAt: at(140) });
ok("Fahrzeit nachtragen geht", drive.status === 200 && drive.d.shift.drives.length === 1, drive.text);
ok("Dieselbe Fahrzeit zweimal wird abgelehnt (409)", (await act(lena, "addDrive", { startAt: at(125), endAt: at(145) })).status === 409);
ok("Fahrzeit über einer Pause wird abgelehnt (409)", (await act(lena, "addDrive", { startAt: at(50), endAt: at(70) })).status === 409);
await wait(600);
const mine = kinds(shift.id), have = mine.map((e) => e.kind);
for (const k of ["shift.start", "shift.pause", "shift.resume", "shift.note", "shift.drive", "shift.stop", "shift.closeout", "shift.edit"]) ok(`In der Kette: ${k}`, have.includes(k), have.join(" "));
ok("Fahrzeit nachgetragen steht mit Von und Bis darin", mine.some((e) => e.summary.startsWith("Fahrzeit nachgetragen") && e.summary.includes(at(120))));
ok("Ort geändert: alter und neuer Wert stehen darin", mine.some((e) => e.summary.includes("„R18 Kundenhaus“ → „R18 Geheimhaus“")), mine.filter((e) => e.kind === "shift.edit").map((e) => e.summary).join(" | "));
ok("Kein Wortlaut von Notizen in der Kette", !/R18-NOTIZ-VERTRAULICH|erste Fassung|viel Staub/.test(JSON.stringify(mine)));
const saved = JSON.parse(readFileSync(heute, "utf8"));
ok("Alter Notiz-Text bleibt an der Schicht lesbar", saved.edits?.some((e) => e.field === "note" && e.from === "erste Fassung" && e.to === "zweite Fassung"), JSON.stringify(saved.edits));
ok("Foto trägt seine Prüfsumme", /^[0-9a-f]{64}$/.test(story.photoSha || ""));
row = (await chain()).shifts?.find((s) => s.id === shift.id);
ok("Nach dem letzten Eintrag passt die Kette wieder zur Schicht", row?.chainCheck === "ok", row?.chainCheck);

const nachtrag = async (startTime, endTime) => { const r = await call(lena, "POST", "corrections", { date: day(new Date(Date.now() - 3 * 86_400_000)), label: "R18 Kundenhaus", startTime, endTime, breakMinutes: 15, reason: "Akku leer" }); return r.d.correction || {}; };
const n1 = await nachtrag("08:00", "10:00"), n2 = await nachtrag("14:00", "15:00");
const frei = await call(chef, "PATCH", "admin/corrections", { id: n1.id, decision: "freigegeben" }), nein = await call(chef, "PATCH", "admin/corrections", { id: n2.id, decision: "abgelehnt", note: "Da war niemand" });
ok("Nachtrag freigeben und ablehnen geht", frei.status === 200 && nein.status === 200, frei.text + nein.text);
ok("Freigegebener Nachtrag steht in der Kette", kinds(frei.d.shiftId).some((e) => e.kind === "time.decide" && e.summary.startsWith("Zeit-Nachtrag freigegeben") && e.digest));
ok("Abgelehnter Nachtrag steht in der Kette", kinds(n2.id).some((e) => e.summary.startsWith("Zeit-Nachtrag abgelehnt")));
const c1 = await chain();
ok("Die neue Zeit passt zur Kette", c1.shifts?.find((s) => s.id === frei.d.shiftId)?.chainCheck === "ok", JSON.stringify(c1.shifts?.map((s) => [s.startAt, s.chainCheck])));
ok("Kette ist lückenlos", c1.chain?.valid === true && c1.chain.count > 15, JSON.stringify(c1.chain));
await Promise.all(Array.from({ length: 12 }, (_, i) => call(chef, "POST", "notes", { text: `gleichzeitig ${i}`, kind: "hinweis" })));
{ const c = (await chain()).chain; ok("Zwölf gleichzeitige Einträge brechen die Kette nicht", c?.valid === true && c.count >= c1.chain.count + 12, JSON.stringify(c)); }
{ // Den letzten Eintrag und seine Spur im Kopf entfernen: das sah bisher niemand.
  const dir = file(`protocol/${A.id}`), last = readdirSync(dir).filter((f) => f !== "head.json").sort().pop(), keep = readFileSync(join(dir, last)), head = readFileSync(join(dir, "head.json"), "utf8");
  rmSync(join(dir, last));
  ok("Fehlt nur die Datei des letzten Eintrags (Server mitten im Schreiben beendet), hilft der Kopf aus", (await chain()).chain?.valid === true);
  const h = JSON.parse(head); delete h.last; writeFileSync(join(dir, "head.json"), JSON.stringify(h));
  const cut = (await chain()).chain;
  ok("Am Ende abgeschnitten: die Kette meldet es und nennt die Stelle", cut?.valid === false && cut.brokenSeq === h.seq, JSON.stringify(cut));
  writeFileSync(join(dir, last), keep); writeFileSync(join(dir, "head.json"), head);
  const mid = readdirSync(dir).sort()[4], was = readFileSync(join(dir, mid), "utf8"); writeFileSync(join(dir, mid), was.replace(/"summary":"/, '"summary":"X'));
  const b = (await chain()).chain; ok("Ein veränderter Eintrag in der Mitte fällt auf", b?.valid === false && b.brokenSeq === JSON.parse(was).seq, JSON.stringify(b));
  writeFileSync(join(dir, mid), was);
  ok("Danach wieder heil", (await chain()).chain?.valid === true);
}

/* ── 2. Rechnung ── */
teil("Rechnung");
const vertrag = (await call(chef, "POST", "contracts", { client: "Kurt Kundmann", hourlyRate: 30, site: "R18 Kundenhaus" })).d.contract;
const von = day(new Date(Date.now() - 10 * 86_400_000)), rechnung = () => call(chef, "POST", "invoices", { contractId: vertrag?.id, from: von, to: today });
const r1 = await rechnung();
ok("Offene Zeit bleibt draußen, der freigegebene Nachtrag steht drin, und es steht dabei", r1.status === 201 && r1.d.invoice.items.length === 1 && r1.d.waiting === 1, r1.text);
ok("Freigeben geht", (await call(chef, "PATCH", "admin/times", { decision: "freigegeben", ids: [shift.id] })).status === 200);
const r2 = await rechnung(), std = (r) => r.d.invoice?.items.reduce((a, i) => a + i.hours, 0).toFixed(2);
// 240 min minus 30 Pause minus 20 Fahrt = 3,17 h, dazu der Nachtrag mit 1,75 h.
ok("Nach der Freigabe stehen beide Zeiten drin, nichts wartet", r2.d.invoice?.items.length === 2 && !r2.d.waiting && std(r2) === "4.92", `${std(r2)} ${r2.text}`);
const fix = await call(chef, "POST", "admin/times", { shiftId: shift.id, startAt: at(0), endAt: at(180), breakMinutes: 30, reason: "Eine Stunde zu viel" }), r3 = await rechnung();
ok("Eine Korrektur ersetzt ihr Original auf der Rechnung", fix.status === 201 && r3.d.invoice?.items.length === 2 && std(r3) === "4.25", `${std(r3)} ${fix.text.slice(0, 120)}`);
const v2 = (await call(chef, "POST", "contracts", { client: "Niemand", hourlyRate: 30, site: "R18 Geheimhaus" })).d.contract;
const ts = (await call(tom, "POST", "shifts", { label: "R18 Geheimhaus", geo: { lat: 48.54, lng: 12.15, accuracy: 10 } })).d.shift; await call(tom, "PATCH", "shifts", { id: ts.id, action: "stop" });
{ const p = `shifts/${enc(tom.email)}/${ts.id}.json`, s = read(p); write(p, { ...s, startAt: at(0), endAt: at(60) }); }
const r4 = await call(chef, "POST", "invoices", { contractId: v2?.id, from: von, to: today });
ok("Nur ungeprüfte Zeiten: keine Rechnung, klarer Satz", r4.status === 422 && r4.d.reason === "not-approved" && r4.d.waiting === 1, r4.text);
const sv = (await call(solo, "POST", "contracts", { client: "Eigener Kunde", hourlyRate: 25 })).d.contract, ss = (await call(solo, "POST", "shifts", { label: "Eigener Kunde" })).d.shift;
await call(solo, "PATCH", "shifts", { id: ss.id, action: "addStory", photo: PNG }); await call(solo, "PATCH", "shifts", { id: ss.id, action: "stop" });
{ const p = `shifts/${enc(solo.email)}/${ss.id}.json`, s = read(p); write(p, { ...s, startAt: at(0), endAt: at(120) }); }
const sr = await call(solo, "POST", "invoices", { contractId: sv?.id, from: von, to: today }), sr2 = await call(solo, "POST", "invoices", { contractId: sv?.id, from: von, to: today });
ok("Allein ohne Firma: die Rechnung braucht keine Freigabe", sr.status === 201 && sr.d.invoice.items.length === 1, sr.text);

/* ── 3. Exporte ── */
teil("Exporte");
for (const [name, path, kind] of [["Zeiten-CSV", `export?format=csv&who=all&from=${von}&to=${today}`, "export.times"], ["Personal-CSV", "staff/export", "export.staff"], ["Lohn-CSV", `admin/payroll/export?month=${month}&format=csv`, "export.payroll"], ["Steuer-CSV", `admin/tax-export?month=${month}&format=csv`, "export.tax"]]) {
  const r = await call(chef, "GET", path), id = /Prüf-ID: ([0-9a-f]{12})/.exec(r.text)?.[1];
  ok(`${name}: Prüfvermerk mit Prüf-ID, die in der Kette steht`, r.status === 200 && Boolean(id) && kette().some((e) => e.kind === kind && e.checksum.startsWith(id)), `${r.status} ${id} ${r.text.slice(-200)}`);
}
const alleCsv = async () => (await call(chef, "GET", `export?format=csv&who=all&from=${von}&to=${today}`)).text;
{ const csv = await alleCsv(); ok("Zeiten-CSV: die erste Zeile sind weiter die Spaltennamen", /^\uFEFF?"Mitarbeiter";"Datum"/.test(csv), csv.slice(0, 60)); }
const eigen = await call(lena, "GET", `export?format=csv&from=${von}&to=${today}`);
ok("Eigener Export der Kraft: mit Prüf-ID und nur eigene Zeiten", /Prüf-ID: [0-9a-f]{12}/.test(eigen.text) && eigen.text.includes("R18 Kundenhaus") && !eigen.text.includes("Geheimhaus"), eigen.text.slice(0, 300));

/* ── 4. Rechte ── */
teil("Rechte");
await call(tom, "PATCH", "profile", { phone: "0163 9998887", street: "Privatweg 77", zip: "80331", city: "München", emergencyName: "Nora Notfall", emergencyPhone: "0163 1112223" });
await call(chef, "POST", "employment", { email: tom.email, hourlyRate: 47.11, kind: "Teilzeit", mode: "paper" });
await call(tom, "POST", "incidents", { kind: "unfall", siteName: "R18 Geheimhaus", description: "R18 Unfall geheimR18", severity: "leicht" });
await call(tom, "POST", "absences", { kind: "krank", from: today, to: today, note: "R18 Krank geheimR18" });
await call(chef, "POST", "admin/assign", { kind: "schedule", forEmail: tom.email, dates: [day(new Date(Date.now() + 2 * 86_400_000))], startTime: "08:00", endTime: "10:00", title: "R18 Tomplan", label: "R18 Geheimhaus" });
await call(tom, "POST", "chat", { toEmail: chef.email, body: "R18 Direkt geheimR18" });
const doc = (await call(chef, "POST", "agreements", { action: "create", to: tom.email, title: "R18 Abmachung geheimR18", text: "R18 Abmachung geheimR18" })).d;
const walk = (await call(tom, "POST", "walkthroughs", { title: "R18 Rundgang geheimR18" })).d.walk;
const tomFoto = await (async () => { const s = (await call(tom, "POST", "shifts", { label: "R18 Geheimhaus", geo: { lat: 48.54, lng: 12.15, accuracy: 10 } })).d.shift, u = (await call(tom, "PATCH", "shifts", { id: s.id, action: "addStory", photo: PNG })).d.shift.story[0].photoUrl; await call(tom, "PATCH", "shifts", { id: s.id, action: "stop" }); return bildPfad(u); })();

const routes = [];
(function go(dir, at) { for (const f of readdirSync(dir, { withFileTypes: true })) if (f.isDirectory()) go(join(dir, f.name), [...at, f.name]); else if (f.name === "route.ts" && /export (async function|const) GET/.test(readFileSync(join(dir, f.name), "utf8"))) routes.push(at.join("/")); })(API, []);
// Anmelde-Wege, Weiterleitungen und der Betreiber-Bereich (eigene Prüfung) bleiben außen vor.
const lese = routes.filter((r) => !r.includes("[") && !/^(auth\/|oauth\/|betreiber|jobs\/run|version|health|newsletter|maps\/config|market\/betreiber|admin\/magic)/.test(r)).sort();
const mitTom = [`staff?email=${enc(tom.email)}`, `employment?email=${enc(tom.email)}`, `availability?email=${enc(tom.email)}`, `profile/card?email=${enc(tom.email)}`, `timesheet?email=${enc(tom.email)}`, `timesheet?shift=${ts.id}`, `shifts/protocol?id=${ts.id}&email=${enc(tom.email)}`, `shifts/report?id=${ts.id}`, `wages?email=${enc(tom.email)}&month=${month}`, `wages/pdf?email=${enc(tom.email)}&month=${month}`, `schedule/detail?email=${enc(tom.email)}&shiftId=${ts.id}`, `archiv/nachweise?person=${enc(tom.email)}`, `chat?with=${enc(tom.email)}`, `agreements/pdf?id=${doc.agreement?.id || doc.id}`, `contracts/pdf?id=${vertrag?.id}`, `invoices/pdf?id=${r3.d.invoice?.id}`, `export?format=csv&who=${enc(tom.email)}`, "export?format=csv&who=all", `focus?site=${enc("R18 Geheimhaus")}`, `objects?id=${geheim?.id}`, `rooms?site=${enc("R18 Geheimhaus")}`, `onsite?site=${enc("R18 Geheimhaus")}`, `handover?site=${enc("R18 Geheimhaus")}`, `export/pdf?kind=object&name=${enc("R18 Geheimhaus")}`, `admin/times?email=${enc(tom.email)}`];
const alle = [...lese, ...mitTom];
const suche = async (who, words, paths = alle) => {
  const hits = [], broken = [];
  for (const p of paths) {
    const r = await call(who, "GET", p);
    if (r.status >= 500 && r.status !== 503) broken.push(`${r.status} ${p}`);
    // Was die Anfrage selbst mitgab, darf die Fehlermeldung wiederholen; gesucht wird in dem, was der Server dazu weiß.
    const w = r.status < 400 ? words.filter((x) => r.text.includes(x)) : words.filter((x) => r.text.includes(x) && !decodeURIComponent(p).includes(x));
    if (w.length) hits.push(`${p.split("?")[0]}: ${w.slice(0, 3).join("+")}`);
  }
  return { hits, broken };
};
{ const a = await suche(null, ["R18", "@test.local", "geheimR18"]); ok(`Ohne Anmeldung geben ${alle.length} Abrufe nichts von der Firma heraus`, !a.hits.length, a.hits.join(", ")); }
const firmaA = ["R18 Glanz", "R18 Kundenhaus", "R18 Geheimhaus", "Geheimgasse", "geheimR18", lena.email, tom.email, chef.email, kunde.email, lena.name, tom.name, kunde.name, A.id, A.inviteCode, "47.11", "47,11"];
for (const [n, p] of [["Leitung der zweiten Firma", chefB], ["Kraft der zweiten Firma", kraftB], ["Konto ohne Firma", solo]]) { const f = await suche(p, firmaA); ok(`${n}: nichts von Firma A in ${alle.length} Abrufen`, !f.hits.length, f.hits.join(", ")); ok(`${n}: kein Abruf stürzt ab`, !f.broken.length, f.broken.join(", ")); }
{ const k = await suche(kunde, [tom.email, lena.email, tom.name, lena.name, "R18 Geheimhaus", "Geheimgasse", "geheimR18", "47.11", "47,11", "0163 9998887", "Privatweg"]);
  ok(`Auftraggeber: kein Name, keine Zeit des Teams und kein fremdes Objekt in ${alle.length} Abrufen`, !k.hits.length, k.hits.join(", ")); ok("Auftraggeber: kein Abruf stürzt ab", !k.broken.length, k.broken.join(", ")); }
{ const w = await suche(lena, ["47.11", "47,11", "Privatweg", "Nora Notfall", "0163 1112223", "R18 Unfall geheimR18", "R18 Krank geheimR18", "R18 Direkt geheimR18", "R18 Abmachung geheimR18", "R18 Rundgang geheimR18"]);
  ok(`Kraft: Lohn, Anschrift, Notfall, Unfall, Krankheit, Chat, Vereinbarung und Rundgang der Kollegen bleiben zu (${alle.length} Abrufe)`, !w.hits.length, w.hits.join(", ")); ok("Kraft: kein Abruf stürzt ab", !w.broken.length, w.broken.join(", ")); }
{ const c = await suche(chef, ["47.11", "47,11", "R18 Unfall geheimR18"]); ok("Gegenprobe: die Leitung findet Lohn und Unfall (die Suche sucht richtig)", c.hits.length >= 2, c.hits.join(", ")); ok("Leitung: kein Abruf stürzt ab", !c.broken.length, c.broken.join(", ")); }
for (const [n, p, want] of [["Auftraggeber", kunde, 403], ["zweite Firma", chefB, 403], ["ohne Anmeldung", null, 401], ["Leitung", chef, 200]]) { const s = (await call(p, "GET", tomFoto)).status; ok(`Schichtfoto von Tom: ${n} bekommt ${want}`, s === want, s); }
const stand = () => JSON.stringify([read(`shifts/${enc(tom.email)}/${ts.id}.json`), read(`companies/${A.id}.json`).sites?.length, count(`invoices/${enc(chef.email)}`), read(`walks/${enc(tom.email)}/${walk.id}.json`)]);
const vor = stand(), versuche = [
  ["PATCH", "shifts", { id: ts.id, action: "edit", note: "FREMD" }], ["PATCH", "shifts", { id: ts.id, action: "delete" }], ["PATCH", "shifts", { id: ts.id, action: "addDrive", startAt: at(5), endAt: at(10) }], ["PATCH", "shifts", { id: ts.id, action: "closeout", closeout: { condition: "leicht" } }],
  ["PATCH", "admin/times", { decision: "freigegeben", ids: [ts.id] }], ["PATCH", "invoices", { id: r3.d.invoice?.id, action: "delete" }], ["POST", "invoices", { contractId: vertrag?.id, from: von, to: today }], ["POST", "invoices/send", { id: r3.d.invoice?.id, to: "x@test.local" }],
  ["PATCH", "walkthroughs", { id: walk.id, action: "delete" }], ["PUT", "focus", { site: "R18 Geheimhaus", rules: [] }], ["POST", "staff", { email: tom.email, form: { iban: "DE00" } }], ["POST", "shifts/report", { id: ts.id, to: "x@test.local" }],
];
const fremde = [lena, kunde, chefB, kraftB, solo];
for (const p of fremde) for (const [m, path, body] of versuche) await call(p, m, path, body);
ok(`Fremdes ändern: nach ${fremde.length * versuche.length} Versuchen ist alles, wie es war`, stand() === vor);

/* ── 5. Firmenwechsel ── */
teil("Firmenwechsel");
const lenaVorher = (await call(lena, "GET", "shifts")).d.shifts.length;
ok("Austritt geht", (await call(lena, "POST", "company", { action: "leave" })).status === 200);
await call(lena, "POST", "company", { action: "join", code: B.inviteCode });
ok("Lena ist jetzt in der zweiten Firma", (await rolle(lena)) === "R18 Fremd:worker", await rolle(lena));
{ const neu = await suche(chefB, ["R18 Kundenhaus", "R18 Geheimhaus", "R18 Tomplan", shift.id], [...lese, `timesheet?email=${enc(lena.email)}`, `timesheet?shift=${shift.id}`, `shifts/protocol?id=${shift.id}&email=${enc(lena.email)}`, `schedule/detail?email=${enc(lena.email)}&shiftId=${shift.id}`, `export?format=csv&who=${enc(lena.email)}&from=${von}&to=${today}`, `admin/calendar?from=${von}&to=${today}`, `admin/times?email=${enc(lena.email)}`, `wages?scope=all&month=${month}`]);
  ok("Die neue Firma sieht keine Zeit und kein Objekt der alten", !neu.hits.length, neu.hits.join(", ")); }
ok("Lena selbst sieht ihre alten Zeiten weiter", (await call(lena, "GET", "shifts")).d.shifts.length === lenaVorher);
{ const csv = await alleCsv(); ok("Die alte Firma behält Lenas Zeiten im Export", csv.includes(lena.name) && csv.includes("R18 Kundenhaus")); }
{ const r = await rechnung(); ok("… und auf der Rechnung", std(r) === "4.25", r.text); }
const foto = bildPfad(story.photoUrl);
ok("… und ihr Schichtfoto (nur die Leitung)", (await call(chef, "GET", foto)).status === 200 && (await call(tom, "GET", foto)).status === 403 && (await call(chefB, "GET", foto)).status === 403);

/* ── 6. Löschen ── */
teil("Löschen");
const bild = async (p) => (await call(p, "PATCH", "profile", { avatar: PNG })).d.me?.avatarUrl;
const b1 = await bild(lena), b2 = await bild(lena), bilder = (p) => count(`users/${enc(p.email)}/avatar`);
ok("Neues Profilbild: das alte liegt nicht weiter herum", b1 && b2 && b1 !== b2 && bilder(lena) === 1 && (await call(lena, "GET", bildPfad(b2))).status === 200, bilder(lena));
await call(lena, "PATCH", "profile", { avatar: null }); ok("Bild entfernt: die Datei ist weg", bilder(lena) === 0, bilder(lena)); await bild(lena);
const ls = (await call(lena, "POST", "shifts", { label: "R18 Haus B", geo: { lat: 48.54, lng: 12.15, accuracy: 10 } })).d.shift;
ok("Bei laufender Schicht erst beenden (409)", (await call(lena, "POST", "privacy", { action: "deleteAccount", confirm: lena.email })).status === 409);
await call(lena, "PATCH", "shifts", { id: ls?.id, action: "stop" });
const morgen = day(new Date(Date.now() + 86_400_000)); await call(chefB, "POST", "admin/assign", { kind: "schedule", forEmail: lena.email, dates: [morgen], startTime: "08:00", endTime: "10:00", title: "Morgen", label: "R18 Haus B" });
ok("Ohne die eigene Adresse wird nichts gelöscht (400)", (await call(lena, "POST", "privacy", { action: "deleteAccount", confirm: "falsch" })).status === 400);
const weg = await call({ ...lena }, "POST", "privacy", { action: "deleteAccount", confirm: lena.email });
ok("Lena löscht ihr Konto", weg.status === 200 && weg.d.kept?.shifts === lenaVorher + 1, weg.text);
ok("Die alte Anmeldung ist tot (401)", (await call(lena, "GET", "shifts")).status === 401);
ok("Konto, Bild, Hinweise und Sitzungen sind weg", !existsSync(file(`users/${enc(lena.email)}.json`)) && count(`users/${enc(lena.email)}`) === 0 && count(`notifications/${enc(lena.email)}`) === 0 && count(`sessions/${enc(lena.email)}`) === 0);
{ const csv = await alleCsv(); ok("Die erste Firma hat Lenas Zeiten weiter im Export, ohne die der zweiten", csv.includes(lena.name) && !csv.includes("R18 Haus B")); }
ok("… Rechnung unverändert, Schichtfoto weiter lesbar", std(await rechnung()) === "4.25" && (await call(chef, "GET", foto)).status === 200);
{ const csv = (await call(chefB, "GET", `export?format=csv&who=${enc(lena.email)}&from=${von}&to=${today}`)).text; ok("Die zweite Firma hat nur die Zeit bei ihr", csv.includes("R18 Haus B") && !csv.includes("Kundenhaus"), csv.slice(0, 200)); }
{ const t = (await call(chefB, "GET", "notifications")).text; ok("Die Leitung erfährt es, mit dem unbesetzten Einsatz", t.includes("hat das Konto gelöscht") && t.includes("Ein geplanter Einsatz ist jetzt unbesetzt")); }
ok("Kette der ersten Firma ist weiter lückenlos", (await chain()).chain?.valid === true);

await call(solo, "POST", "schedule", { date: morgen, startTime: "09:00", endTime: "10:00", title: "Eigenes" }); await call(solo, "POST", "walkthroughs", { title: "Eigener Rundgang" }); await bild(solo);
await call(solo, "PATCH", "invoices", { id: sr.d.invoice?.id, action: "status", status: "open" });
const auskunft = (await call(solo, "POST", "privacy", { action: "export" })).d;
ok("Auskunft enthält auch Verträge, Rechnungen und Rundgänge", auskunft.contracts?.length === 1 && auskunft.invoices?.length === 2 && auskunft.walkthroughs?.length === 1 && !JSON.stringify(auskunft).includes("passwordHash"));
const sw = await call({ ...solo }, "POST", "privacy", { action: "deleteAccount", confirm: solo.email }), se = enc(solo.email);
const rest = ["shifts", "schedule", "walks", "contracts", "notifications", "sessions", "users", "shifts-deleted"].filter((d) => count(`${d}/${se}`)); if (existsSync(file(`users/${se}.json`))) rest.push("konto");
ok("Allein ohne Firma: Zeiten, Fotos, Plan, Rundgänge, Verträge und Bild sind ganz weg", sw.status === 200 && !rest.length, `${sw.text} Rest: ${rest.join(", ")}`);
ok("… nur die ausgestellte Rechnung bleibt, der Entwurf ist weg", sr2.status === 201 && count(`invoices/${se}`) === 1 && existsSync(file(`invoices/${se}/${sr.d.invoice?.id}.json`)));

const anBetreiber = () => mails("info@stundello.com"), post0 = anBetreiber().length;
const antrag = await call(chefB, "POST", "privacy", { action: "deleteAccount", confirm: chefB.email });
ok("Inhaberin stellt den Antrag, die Firma bleibt", antrag.d.pending === true && (await rolle(chefB)) === "R18 Fremd:inhaber", antrag.text);
ok("Der Betreiber bekommt sofort eine Mail mit der Frist", anBetreiber().length === post0 + 1 && anBetreiber().some((m) => m.subject.includes("Löschantrag: R18 Fremd") && /Frist/.test(m.html || "")), JSON.stringify(anBetreiber().map((m) => m.subject)));
const nochmal = await call(chefB, "POST", "privacy", { action: "deleteAccount", confirm: chefB.email });
ok("Noch einmal getippt: dieselbe Frist, keine zweite Mail", nochmal.d.dueBy === antrag.d.dueBy && anBetreiber().length === post0 + 1);
if (process.env.CRON_SECRET) {
  const lauf = () => fetch(`${BASE}/api/jobs/run`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } }).then((r) => r.json()), pfad = `deletion-requests/${enc(chefB.email)}.json`;
  await lauf(); ok("30 Tage vorher: noch keine Erinnerung", anBetreiber().length === post0 + 1);
  write(pfad, { ...read(pfad), requestedAt: new Date(Date.now() - 32 * 86_400_000).toISOString(), dueBy: new Date(Date.now() - 2 * 86_400_000).toISOString() });
  const l = await lauf(); ok("Frist überschritten: der Hintergrund-Lauf erinnert", l.report?.deletionsReminded === 1 && anBetreiber().some((m) => m.subject.startsWith("Überfällig: Löschantrag R18 Fremd")), JSON.stringify(l.report || l));
  await lauf(); ok("… am selben Tag nur einmal", anBetreiber().length === post0 + 2, anBetreiber().length - post0);
} else console.log("–     Erinnerung nicht geprüft: CRON_SECRET fehlt");
await call(chefB, "POST", "privacy", { action: "cancelDeletion" });
ok("Zurücknehmen geht und der Betreiber erfährt es", !(await call(chefB, "GET", "privacy")).d.deletionDueBy && anBetreiber().some((m) => m.subject.includes("zurückgenommen: R18 Fremd")));

console.log(bad ? `\n${good} richtig, ${bad} FALSCH` : `\nAlles richtig (${good})`);
process.exit(bad ? 1 : 0);
