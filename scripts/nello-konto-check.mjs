#!/usr/bin/env node
/**
 * Nellos Gedächtnis je Konto (D2), Auftraggeber mit Nello und Konnektor (M23), Anleitung beim Verbinden (D8), Objekt-Karten (M135).
 *   BASE=http://localhost:3120 DATA=/tmp/daten node scripts/nello-konto-check.mjs     (Server ohne KI-Schlüssel, frischer Datenordner)
 */
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";

const BASE = (process.env.BASE || "http://localhost:3120").replace(/\/$/, ""), DATA = process.env.DATA;
let bad = 0;
const step = (name, ok, extra = "") => { console.log(`${ok ? "ok    " : "FEHLT "}${name}${extra && !ok ? ` (${extra})` : ""}`); if (!ok) bad += 1; };
const json = (r) => r.json().catch(() => ({}));
const call = async (method, path, body, cookie, more = {}) => {
  const r = await fetch(BASE + path, { method, redirect: "manual", headers: { "Content-Type": "application/json", "Accept-Language": "de", ...(cookie ? { Cookie: cookie } : {}), ...more }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, cookie: (r.headers.get("set-cookie") || "").split(";")[0], ...(await json(r)) };
};
const stamp = Date.now().toString(36);
async function person(name, key) {
  const email = `${key}-09-${stamp}@test.local`;
  const { devCode } = await call("POST", "/api/auth/code/request", { email });
  const r = await call("POST", "/api/auth/register", { name, email, code: devCode });
  return { email, cookie: r.cookie };
}
const chef = await person("Stefan Chef", "chef"), lena = await person("Lena Kraft", "lena"), kunde = await person("Karl Kunde", "kunde"), fremd = await person("Fremde Chefin", "fremd");
const firma = await call("POST", "/api/company", { action: "create", name: "Glanz GmbH" }, chef.cookie);
await call("POST", "/api/company", { action: "create", name: "Andere GmbH" }, fremd.cookie);
for (const p of [lena, kunde]) await call("POST", "/api/company", { action: "join", code: firma.company?.inviteCode }, p.cookie);
for (const name of ["Praxis Dr. Sommer", "Injoy Altötting"]) await call("POST", "/api/company", { action: "site.add", name, lat: 48.54, lng: 12.15, zip: "84028", city: "Landshut" }, chef.cookie);
await call("POST", "/api/company", { action: "invite", email: kunde.email, client: true }, chef.cookie);
const mine = await call("GET", "/api/company", null, chef.cookie);
const praxis = mine.company?.sites?.find((s) => s.name === "Praxis Dr. Sommer");
await call("POST", "/api/company", { action: "site.client", siteId: praxis?.id, clientEmail: kunde.email }, chef.cookie);
step("Firma, Kraft, Auftraggeber, zwei Objekte", mine.company?.sites?.length === 2 && (await call("GET", "/api/company", null, kunde.cookie)).myMemberRole === "client", JSON.stringify(mine).slice(0, 200));

const ask = (p, text, more = {}) => call("POST", "/api/ai/ask", { text, ...more }, p.cookie);
const book = (p) => call("GET", "/api/ai/memory", null, p.cookie);

console.log("\nGedächtnis");
let r = await ask(chef, "Merk dir, dass die Müllabfuhr in der Praxis dienstags kommt");
step("Merken im Gespräch", r.reply === "Gemerkt." && r.memory?.[0]?.text === "Die Müllabfuhr in der Praxis dienstags kommt", JSON.stringify(r));
r = await ask(chef, "Merk dir: Lena ist oft krank");
step("Krankheit wird abgelehnt", /an kein Sprachmodell|nie/.test(r.reply) && !r.memory, r.reply);
r = await ask(chef, "Merk dir, dass Lena 15 € pro Stunde bekommt");
step("Lohn wird abgelehnt", /Lohn/.test(r.reply) && !r.memory, r.reply);
r = await ask(chef, "Merk dir den Alarmcode 4711");
step("Codes werden abgelehnt", /Codes/.test(r.reply) && !r.memory, r.reply);
r = await call("POST", "/api/ai/memory", { action: "add", text: "Volker hatte einen Unfall" }, chef.cookie);
step("Auch die Seite lehnt ab", r.status === 400 && r.why === "health", JSON.stringify(r));
r = await call("POST", "/api/ai/memory", { action: "add", text: "ich mag kurze Antworten" }, chef.cookie);
step("Auf der Seite ergänzen", r.items?.length === 2 && r.items[0].text === "Ich mag kurze Antworten", JSON.stringify(r));
r = await call("POST", "/api/ai/memory", { action: "add", text: "Ich mag kurze Antworten" }, chef.cookie);
step("Doppelt gibt es nur einmal", r.items?.length === 2);
r = await ask(chef, "Wann kommt die Müllabfuhr in der Praxis?");
step("Ohne Sprachmodell daraus geantwortet", /dienstags/.test(r.reply), r.reply);
r = await ask(chef, "Was hast du dir gemerkt?");
step("Zeigen im Gespräch", r.memory?.length === 2 && /Müllabfuhr/.test(r.reply), JSON.stringify(r));
step("Die Kraft sieht davon nichts", (await book(lena)).items?.length === 0 && /noch nichts/.test((await ask(lena, "Was hast du dir gemerkt?")).reply));
const id = (await book(chef)).items.find((m) => /Müll/.test(m.text)).id;
await call("POST", "/api/ai/memory", { action: "delete", id }, lena.cookie);
step("Fremdes lässt sich nicht löschen", (await book(chef)).items.length === 2);
r = await ask(chef, "Vergiss das mit der Müllabfuhr");
step("Vergessen im Gespräch", /^Vergessen/.test(r.reply) && (await book(chef)).items.length === 1, r.reply);
r = await ask(chef, "Vergiss alles");
step("„Vergiss alles“ fragt erst nach", r.memory?.length === 1 && (await book(chef)).items.length === 1, r.reply);
r = await ask(chef, "Vergiss alles, was du dir gemerkt hast");
step("Dann ist alles weg", (await book(chef)).items.length === 0, r.reply);
await ask(lena, "Merk dir, ich arbeite lieber früh");
const out = await call("POST", "/api/privacy", { action: "export" }, lena.cookie);
step("Steht im Daten-Export", out.nelloMemory?.[0]?.text === "Ich arbeite lieber früh", JSON.stringify(out.nelloMemory));
step("Ohne Anmeldung kein Zugriff", (await call("GET", "/api/ai/memory")).status === 401);

console.log("\nObjekt-Karten");
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
const made = await call("POST", "/api/admin/assign", { kind: "schedule", forEmail: lena.email, dates: [today], startTime: "08:00", endTime: "10:00", label: "Praxis Dr. Sommer", title: "Reinigung" }, chef.cookie);
r = await ask(chef, "Welche Objekte haben wir?", { cards: 2 });
step("Leitung: Karte mit Einsatz von heute", r.show?.kind === "sites" && r.show.items[0].site === "Praxis Dr. Sommer" && r.show.items[0].text === "Lena" && r.show.items[0].value === "08:00–10:00", `${made.status} ${made.error} ${JSON.stringify(r).slice(0, 300)}`);
r = await ask(chef, "Welche Objekte haben wir?");
step("Ältere App: dieselbe Antwort als Text", !r.show && /Praxis Dr\. Sommer/.test(r.reply), r.reply);

console.log("\nAuftraggeber");
r = await ask(kunde, "Welche Objekte habe ich?", { cards: 2 });
step("Nur das eigene Objekt", r.show?.items?.length === 1 && r.show.items[0].site === "Praxis Dr. Sommer" && !/Injoy/.test(JSON.stringify(r)), JSON.stringify(r).slice(0, 300));
r = await ask(kunde, "Wann ist der nächste Termin?", { cards: 2 });
step("Termin ohne Namen", r.show?.items?.[0]?.value === "08:00–10:00" && !/Lena/.test(JSON.stringify(r)), JSON.stringify(r).slice(0, 300));
r = await ask(kunde, "Merk dir, dass samstags niemand im Haus ist");
step("Auftraggeber haben ihr eigenes Gedächtnis", r.reply === "Gemerkt.", r.reply);
r = await ask(kunde, "Wer arbeitet heute wo?");
step("Vom Team erfährt er nichts", !/Lena/.test(JSON.stringify(r)), r.reply);
const links = await call("GET", "/api/connectors", null, kunde.cookie);
step("„KI verbinden“ geht, mit eigenem Text", links.status === 200 && /Auftraggeber/.test(links.masterPrompt || ""));
step("Meldungen der eigenen KI", (await call("GET", "/api/connectors/activity", null, kunde.cookie)).status === 200);

/** Verbinden wie Claude: registrieren, erlauben, Schlüssel holen. */
async function connect(p) {
  const back = "https://claude.ai/api/mcp/auth_callback";
  const reg = await call("POST", "/api/oauth/register", { client_name: "Claude", redirect_uris: [back], token_endpoint_auth_method: "none" });
  const verifier = randomBytes(32).toString("base64url"), challenge = createHash("sha256").update(verifier).digest("base64url");
  const params = { response_type: "code", client_id: reg.client_id, redirect_uri: back, code_challenge: challenge, code_challenge_method: "S256", state: "x", resource: `${BASE}/api/mcp` };
  const page = await (await fetch(`${BASE}/verbinden?${new URLSearchParams(params)}`, { headers: { Cookie: p.cookie } })).text();
  const allow = await call("POST", "/api/oauth/authorize", { params, allow: true }, p.cookie, { Origin: BASE });
  const code = new URL(allow.redirect || "http://x").searchParams.get("code");
  const t = await json(await fetch(`${BASE}/api/oauth/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: back, client_id: reg.client_id, code_verifier: verifier }) }));
  return { page, token: t.access_token };
}
let n = 0;
const rpc = (token, method, params) => call("POST", "/api/mcp", { jsonrpc: "2.0", id: ++n, method, params }, null, { Authorization: `Bearer ${token}` });
const tool = async (token, name, args = {}) => { const a = await rpc(token, "tools/call", { name, arguments: args }); return { error: a.result?.isError, text: a.result?.content?.[0]?.text || "" }; };

const k = await connect(kunde);
step("Auftraggeber: Seite zum Erlauben sagt, was gelesen wird", /Ändern kann sie nichts/.test(k.page));
step("Auftraggeber: KI verbunden, Zugang trägt unseren Namen", /^stundello_/.test(k.token || ""), String(k.token).slice(0, 12));
const hello = await rpc(k.token, "initialize", { protocolVersion: "2025-06-18", clientInfo: { name: "Claude" } });
step("Begrüßung für Auftraggeber", /Auftraggeber/.test(hello.result?.instructions || ""), JSON.stringify(hello).slice(0, 200));
const tools = (await rpc(k.token, "tools/list")).result?.tools || [];
step("Vier Werkzeuge, alle nur zum Lesen", tools.length === 4 && tools.every((t) => t.annotations.readOnlyHint));
let all = "";
for (const t of tools) { const a = await tool(k.token, t.name); all += a.text; if (a.error) step(t.name, false, a.text); }
step("Liest Objekt und Termin, nie Team oder andere Objekte", /Praxis Dr\. Sommer/.test(all) && /08:00/.test(all) && !/Lena|Injoy|Stefan|@/.test(all), all);
for (const name of ["stundello_team_list", "schifta_team_list", "stundello_schedule_create", "stundello_times_list"]) { const a = await tool(k.token, name); step(`${name} bleibt zu`, a.error === true && !/Lena/.test(a.text), a.text); }

console.log("\nKonnektor der Leitung");
const c = await connect(chef);
const init = await rpc(c.token, "initialize", { protocolVersion: "2025-06-18", clientInfo: { name: "Claude" } });
step("Anleitung kommt beim Verbinden mit", /stundello_schedule_create/.test(init.result?.instructions || "") && !/schifta/.test(JSON.stringify(init)));
step("Vorlage „stundello“", (await rpc(c.token, "prompts/list")).result?.prompts?.[0]?.name === "stundello" && /Master-Prompt/.test((await rpc(c.token, "prompts/get", { name: "stundello" })).result?.messages?.[0]?.content?.text || ""));
const names = new Set(((await rpc(c.token, "tools/list")).result?.tools || []).map((t) => t.name));
const told = [...(`${init.result?.instructions} ${(await call("GET", "/api/connectors", null, chef.cookie)).masterPrompt}`).matchAll(/stundello_[a-z_]*[a-z]/g)].map((m) => m[0]);
step("Alle genannten Werkzeuge gibt es", told.length > 20 && told.every((t) => names.has(t)), told.filter((t) => !names.has(t)).join(", "));
step("Und alle Werkzeuge sind erklärt", [...names].every((t) => told.includes(t)), [...names].filter((t) => !told.includes(t)).join(", "));
const old = (c.token || "").replace(/^stundello_/, "schifta_");
step("Zugänge mit altem Namen gelten weiter", Boolean((await rpc(old, "ping")).result));
step("Im Tarif Free liest die KI", !(await tool(c.token, "stundello_sites_list")).error);
const no = await tool(c.token, "stundello_schedule_create", { forEmail: lena.email, dates: [today], startTime: "12:00", endTime: "13:00", title: "Test" });
step("Im Tarif Free trägt sie nichts ein", no.error === true && /Plus/.test(no.text), no.text);

console.log("\nKonto löschen");
const gone = await call("POST", "/api/privacy", { action: "deleteAccount", confirm: lena.email }, lena.cookie);
const file = DATA && join(DATA, "tmax", "nello-memory", `${encodeURIComponent(lena.email)}.json`);
step("Mit dem Konto ist auch das Gedächtnis weg", gone.ok === true && (!file || !existsSync(file)), JSON.stringify(gone));

console.log(bad ? `\n${bad} Fehler` : "\nAlles richtig");
process.exit(bad ? 1 : 0);
