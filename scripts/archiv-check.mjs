/**
 * Prüfung Archiv, Code per E-Mail, Nachweise, Anstellung und „Start erst nach Unterschrift" (30.12.2026).
 *   node scripts/archiv-check.mjs
 * Läuft ohne Server gegen einen frischen Datenordner; die Routen werden direkt aufgerufen, Mails nur abgefangen.
 */
import { mkdtempSync, readdirSync, readFileSync, statSync } from "fs";
import { createRequire } from "module";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = mkdtempSync(join(tmpdir(), "archiv-check-"));
Object.assign(process.env, { SCHIFTA_DATA_DIR: dataDir, SCHIFTA_DATA_BACKEND: "file", SCHIFTA_OTP_DEV_ECHO: "1", AUTH_SECRET: "pruefstand-geheimnis-mit-mehr-als-32-zeichen", BETREIBER_EMAILS: "chef@betreiber.test" });
for (const k of ["BLOB_READ_WRITE_TOKEN", "SCHIFTA_RATELIMIT_MULTIPLIER", "RESEND_API_KEY"]) delete process.env[k];
const jiti = createRequire(import.meta.url)("jiti")(ROOT, { interopDefault: true, alias: { "@": join(ROOT, "src") } });
const lib = (p) => jiti(join(ROOT, "src", p));

let failed = 0, passed = 0;
const check = (name, ok, detail = "") => { ok ? passed++ : failed++; console.log(`${ok ? "OK  " : "FEHL"}  ${name}${ok || !detail ? "" : `  (${detail})`}`); };
const codes = new Map();
const realLog = console.log;
console.log = (...a) => { const m = String(a[0]).match(/^\[archiv\] Prüfstand-Code für (\S+): (\d{6})$/); if (m) codes.set(m[1], m[2]); else realLog(...a); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const store = lib("lib/store.ts"), archiv = lib("lib/archiv.ts"), nach = lib("lib/nachweise.ts"), anst = lib("lib/anstellung.ts"), betreiber = lib("lib/betreiber.ts");
const route = lib("app/api/archiv/offen/route.ts");
let ipNo = 0;
const post = async (body, ip = `10.0.0.${++ipNo}`) => {
  const r = await route.POST(new Request("http://x/api/archiv/offen", { method: "POST", headers: { "x-forwarded-for": ip }, body: JSON.stringify(body) }));
  const type = r.headers.get("content-type") || "";
  return { status: r.status, body: type.includes("json") ? await r.json() : Buffer.from(await r.arrayBuffer()), type };
};
const same = (a, b) => a.status === b.status && JSON.stringify(a.body) === JSON.stringify(b.body);

const company = { id: "firma-a", name: "Reinigung A", ownerEmail: "chefin@a.test", inviteCode: "AAAA", sites: [], createdAt: new Date().toISOString() };
const other = { ...company, id: "firma-b", name: "Reinigung B", ownerEmail: "chef@b.test", inviteCode: "BBBB" };
const user = (email, name, more = {}) => ({ id: email, email, name, role: "solo", createdAt: new Date().toISOString(), ...more });
const anna = user("anna@test.de", "Anna Test", { companyId: company.id, memberRole: "worker", memberships: [{ companyId: other.id, memberRole: "worker" }] });
const boss = user(company.ownerEmail, "Chefin A", { role: "lead" });
for (const c of [company, other]) await store.putJson(`tmax/companies/${c.id}.json`, c);
for (const u of [anna, boss]) await store.putJson(`tmax/users/${encodeURIComponent(u.email)}.json`, u);

const card = await archiv.archivFor(anna.email);
const known = card.number, unknown = known === "111111111" ? "222222222" : "111111111";

/* ── Code anfordern und prüfen ── */
const a = await post({ action: "code", number: known }), b = await post({ action: "code", number: unknown });
check("Anfordern: gleiche Antwort bei unbekannter Nummer", a.status === 200 && same(a, b), JSON.stringify([a, b]));
await wait(400);
check("Code geht nur an die hinterlegte Adresse", codes.size === 1 && codes.has(anna.email));
const right = codes.get(anna.email), wrong = right === "000000" ? "111111" : "000000";
const w1 = await post({ action: "pruefen", number: known, code: wrong }), w2 = await post({ action: "pruefen", number: unknown, code: wrong });
check("Falscher Code: gleiche Antwort bei unbekannter Nummer", w1.status === 403 && same(w1, w2), JSON.stringify([w1, w2]));
const raw = JSON.stringify(await store.getJson(`tmax/archiv-mc/${known}.json`));
check("Gespeichert ist nur die Prüfsumme, nie der Code", !raw.includes(`"${right}"`));
const ok = await post({ action: "pruefen", number: known, code: right });
check("Richtiger Code öffnet", ok.status === 200 && Boolean(ok.body.ticket), JSON.stringify(ok.body));
check("Code gilt nur einmal", (await post({ action: "pruefen", number: known, code: right })).status === 403);

/* ── Versuche und Ablauf ── */
await archiv.sendeArchivCode(known);
let c = codes.get(anna.email);
for (let i = 0; i < 5; i++) await archiv.pruefeArchivCode(known, c === "000000" ? "111111" : "000000");
check("Nach 5 falschen Eingaben ist der Code tot", (await archiv.pruefeArchivCode(known, c)) === null);
await archiv.sendeArchivCode(known);
c = codes.get(anna.email);
const rec = await store.getJson(`tmax/archiv-mc/${known}.json`);
check("Code gilt 5 Minuten", Math.abs(Date.parse(rec.expiresAt) - Date.now() - 300_000) < 5_000);
await store.putJson(`tmax/archiv-mc/${known}.json`, { ...rec, expiresAt: new Date(Date.now() - 1000).toISOString() });
check("Abgelaufener Code öffnet nicht", (await archiv.pruefeArchivCode(known, c)) === null);

/* ── Drosselung zählt für jede Nummer gleich ── */
const burst = async (number, action) => { const out = []; for (let i = 0; i < 10; i++) out.push(await post({ action, number, code: "123123" })); return out.map((r) => `${r.status}:${r.body.reason || ""}`).join(" "); };
const s1 = await burst("333333333", "code"), s2 = await burst(known, "code");
check("Versand gedrosselt (3 je Viertelstunde), bekannt wie unbekannt", s1.includes("429") && s1.split(" ").filter((x) => x.startsWith("200")).length === 3 && s2.split(" ").filter((x) => x.startsWith("200")).length === 2, `${s1} | ${s2}`);
const t1 = await burst("444444444", "pruefen");
check("Eingaben gedrosselt (8 je Viertelstunde und Nummer, auch über viele Anschlüsse)", t1.split(" ").filter((x) => x.startsWith("403")).length === 8 && t1.includes("429"), t1);

/* ── Schein ── */
const ticket = ok.body.ticket;
check("Schein öffnet die Übersicht mit Nachweisen", Array.isArray((await post({ ticket })).body.nachweise));
check("Veränderter Schein gilt nicht", (await archiv.openTicket(`${ticket.slice(0, -2)}xx`)) === null);
check("Schein läuft nach 15 Minuten ab", (await archiv.openTicket(ticket, Date.now() + 16 * 60_000)) === null);
await archiv.saveArchiv({ ...card, rev: card.rev + 1 });
check("Neuer Code in der App beendet den Schein", (await archiv.openTicket(ticket)) === null);
const on = { ...card, rev: card.rev + 1, on: true };
await archiv.saveArchiv(on);
const viaCard = await post({ number: known, code: archiv.codeOf(on) });
check("Abrufcode öffnet weiter, aber ohne Nachweise", viaCard.status === 200 && !("nachweise" in viaCard.body));
check("Abrufcode lädt keinen Nachweis", (await post({ number: known, code: archiv.codeOf(on), nachweis: "e.firma-a" })).status === 403);

/* ── Support-Code ── */
const req = new Request("http://x", { headers: { "x-forwarded-for": "9.9.9.9" } });
const quiet = async () => {};
check("Support-Code nur vom Betreiber", (await archiv.supportArchivCode(req, anna.email, anna.email, quiet)) === null);
const sup = await archiv.supportArchivCode(req, "chef@betreiber.test", anna.email, quiet);
check("Support-Code bringt nur Nummer, Code, Ablauf", sup && Object.keys(sup).sort().join() === "code,expiresAt,number");
check("Ausstellen steht im Betreiber-Protokoll", (await betreiber.protokollLesen()).some((z) => z.art === "archivcode" && z.was === anna.email));
check("Support-Code öffnet einmal", Boolean(await archiv.pruefeArchivCode(known, sup.code, req)) && (await archiv.pruefeArchivCode(known, sup.code, req)) === null);
check("Einlösen steht im Protokoll", (await betreiber.protokollLesen()).some((z) => z.art === "archivein"));

/* ── Anstellung und J4 ── */
check("Ungültige Angaben werden abgelehnt", !anst.cleanAnstellung({ art: "chef" }, boss).ok && !anst.cleanAnstellung({ art: "minijob", stundenlohn: -1 }, boss).ok);
const clean = anst.cleanAnstellung({ art: "minijob", stundenJeWoche: "10", stundenlohn: "14,60", beginn: "2027-01-02", befristet: false, unterlagen: ["Ausweis", "Ausweis", "Führungszeugnis"] }, boss);
check("Angaben werden bereinigt", clean.ok && clean.value.stundenlohn === 14.6 && clean.value.unterlagen.length === 2);
const invite = { id: "i1", companyId: company.id, token: "t".repeat(32), role: "worker", createdBy: boss.email, createdByName: boss.name, createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 9e8).toISOString(), invitedEmail: anna.email, usedBy: [{ email: anna.email, name: anna.name, at: new Date().toISOString() }] };
await store.putJson(`tmax/invites/${invite.token}.json`, invite);
await anst.saveInviteAnstellung(invite.token, clean.value);
check("Nach dem Annehmen an der Mitgliedschaft", (await anst.anstellungVon(company.id, anna.email))?.stundenlohn === 14.6);
check("Andere Firma sieht die Angaben nicht", (await anst.anstellungVon(other.id, anna.email)) === null);
check("Schalter aus: kein Hindernis", (await anst.startSperre(company, anna)) === null);
const strict = { ...company, startNachUnterschrift: true };
check("Schalter an ohne Unterschrift: gesperrt", (await anst.startSperre(strict, anna))?.reason === "unterschrift");
check("Inhaberin nie gesperrt", (await anst.startSperre(strict, boss)) === null);

/* ── Nachweise ── */
const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpEIgAAAABJRU5ErkJggg==";
const put = (by, co, more = {}) => nach.ladeHoch({ person: anna, by, company: co, art: "papiervertrag", titel: "Vertrag auf Papier", seiten: [png], ...more });
check("Kein HTML, keine falsche Datei", !(await put(anna, company, { seiten: ["data:text/html;base64,PGI+"] })).ok && !(await put(anna, company, { seiten: ["data:application/pdf;base64,aGFsbG8="] })).ok);
const own = await put(anna, company, { fuer: "Ausweis", art: "unterlage", titel: "Ausweis" });
check("Selbst hochgeladen zählt nicht als Unterschrift", own.ok && (await anst.startSperre(strict, anna))?.reason === "unterschrift");
check("Verlangte Unterlagen zeigen, was da ist", JSON.stringify(await anst.verlangteUnterlagen(anna, company.id)) === JSON.stringify([{ name: "Ausweis", da: true }, { name: "Führungszeugnis", da: false }]));
const paper = await put(boss, company);
check("Von der Leitung abgelegter Papiervertrag hebt die Sperre auf", paper.ok && (await anst.startSperre(strict, anna)) === null);
const foreign = await put(anna, other, { titel: "Vertrag bei B" });
await store.putJson(`tmax/shifts/${encodeURIComponent(anna.email)}/s1.json`, { id: "s1", userEmail: anna.email, companyId: company.id, status: "done", startAt: "2026-11-03T08:00:00.000Z", endAt: "2026-11-03T11:00:00.000Z", breaks: [], label: "Praxis", approval: { status: "freigegeben", by: boss.email, at: "2026-11-30T10:00:00.000Z" } });
await store.putJson(`tmax/shifts/${encodeURIComponent(anna.email)}/s2.json`, { id: "s2", userEmail: anna.email, companyId: company.id, status: "done", startAt: "2026-12-03T08:00:00.000Z", endAt: "2026-12-03T11:00:00.000Z", breaks: [] });
const all = await nach.nachweiseVon(anna), lead = await nach.nachweiseVon(anna, company.id);
check("Die Person sieht beide Firmen", all.some((n) => n.id === `u.${foreign.upload.id}`) && all.some((n) => n.companyId === company.id));
check("Die Leitung sieht nur die eigene Firma", lead.length > 0 && lead.every((n) => n.companyId === company.id));
const zettel = all.filter((n) => n.art === "stundenzettel").map((n) => `${n.companyId} ${n.monat}`).join();
check("Nur freigegebene Monate als Stundenzettel", zettel === "firma-a 2026-11", zettel);
check("Einladung angenommen steht als Bestätigung da", lead.some((n) => n.art === "bestaetigung"));
for (const n of lead) { const pdf = await nach.nachweisPdf(anna, n.id, company.id); check(`PDF ${n.titel}`, pdf?.data.subarray(0, 5).toString() === "%PDF-"); }
check("Leitung bekommt keine PDF einer anderen Firma", (await nach.nachweisPdf(anna, `u.${foreign.upload.id}`, company.id)) === null);
check("Fremdes Konto bekommt sie nicht", (await nach.nachweisPdf(boss, `u.${foreign.upload.id}`)) === null);
const files = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? files(p) : [p]; });
check("Dateien liegen verschlüsselt", files(join(dataDir, "tmax/nachweise-datei")).every((f) => !readFileSync(f, "utf8").includes("iVBOR")));
check("Zurücknehmen nur durch den, der hochlud", (await nach.loescheUpload(anna.email, paper.upload.id, anna.email)) === null && Boolean(await nach.loescheUpload(anna.email, paper.upload.id, boss.email)));
await archiv.dropArchiv(anna.email);
check("Konto löschen nimmt eigene Uploads und den Zugang mit", (await nach.listUploads(anna.email)).length === 0 && (await archiv.openTicket(ticket)) === null);

console.log = realLog;
console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
process.exit(failed ? 1 : 0);
