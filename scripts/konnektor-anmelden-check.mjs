#!/usr/bin/env node
/**
 * Geht den ganzen Weg einer fremden KI (Claude, ChatGPT) gegen einen lokalen Server durch:
 * Adresse ohne Zugang → Wegweiser → Selbst-Registrierung → anmelden und erlauben → Schlüssel holen → Werkzeuge → Einsatz planen
 * → Einsatz steht im Plan der Person → Meldung in der App → Schlüssel erneuern → trennen.
 *
 *   SCHIFTA_OTP_DEV_ECHO=1 SCHIFTA_DATA_BACKEND=file SCHIFTA_DATA_DIR=/tmp/kdata AUTH_SECRET=<32+ Zeichen> npx next dev -p 3113
 *   BASE=http://localhost:3113 DATA=/tmp/kdata node scripts/konnektor-anmelden-check.mjs
 */
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = (process.env.BASE || "http://localhost:3113").replace(/\/$/, "");
const DATA = process.env.DATA || "/tmp/kdata";
let bad = 0;
const step = (name, ok, extra = "") => { console.log(`${ok ? "ok    " : "FEHLT "}${name}${extra ? ` (${extra})` : ""}`); if (!ok) bad += 1; };
const json = (r) => r.json().catch(() => ({}));
const post = (path, body, headers = {}) => fetch(BASE + path, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

// Person und Firma
const stamp = Date.now().toString(36), mail = `chef-${stamp}@test.local`, mate = `lena-${stamp}@test.local`;
async function person(name, email) {
  const { devCode } = await json(await post("/api/auth/code/request", { email }));
  const r = await post("/api/auth/register", { name, email, code: devCode });
  return (r.headers.get("set-cookie") || "").split(";")[0];
}
const chef = await person("Stefan Chef", mail), lena = await person("Lena Kraft", mate);
const firma = await json(await post("/api/company", { action: "create", name: "Glanz GmbH" }, { Cookie: chef }));
await post("/api/company", { action: "join", code: firma.company?.inviteCode }, { Cookie: lena });
step("Firma mit zwei Personen", Boolean(firma.company?.id && lena));
const tarif = (t) => { const f = join(DATA, "tmax", "companies", `${firma.company.id}.json`), c = JSON.parse(readFileSync(f, "utf8")); c.tarif = t; writeFileSync(f, JSON.stringify(c)); };

// 1. Ohne Zugang: 401 mit Wegweiser
const first = await post("/api/mcp", { jsonrpc: "2.0", id: 1, method: "initialize", params: {} });
const guide = /resource_metadata="([^"]+)"/.exec(first.headers.get("www-authenticate") || "")?.[1];
step("ohne Zugang 401 mit Wegweiser", first.status === 401 && Boolean(guide), guide);
const meta = await json(await fetch(guide));
step("Wegweiser nennt genau diese Adresse", meta.resource === `${BASE}/api/mcp`, meta.resource);
const as = await json(await fetch(`${meta.authorization_servers[0]}/.well-known/oauth-authorization-server`));
step("Anmelde-Adressen da", Boolean(as.authorization_endpoint && as.token_endpoint && as.registration_endpoint));

// 2. Selbst-Registrierung wie Claude
const back = "https://claude.ai/api/mcp/auth_callback";
const reg = await json(await fetch(as.registration_endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ client_name: "Claude", redirect_uris: [back], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }) }));
step("KI registriert sich", Boolean(reg.client_id));

// 3. Seite zum Erlauben: angemeldet zeigt sie die Frage
const verifier = randomBytes(32).toString("base64url"), challenge = createHash("sha256").update(verifier).digest("base64url");
const params = { response_type: "code", client_id: reg.client_id, redirect_uri: back, code_challenge: challenge, code_challenge_method: "S256", state: "abc", scope: "schifta", resource: `${BASE}/api/mcp` };
const page = await fetch(`${as.authorization_endpoint}?${new URLSearchParams(params)}`, { headers: { Cookie: chef, "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)" } });
const html = await page.text();
step("Seite zum Erlauben öffnet sich am Handy", page.status === 200 && /Claude/.test(html), String(page.status));
const out = await fetch(`${as.authorization_endpoint}?${new URLSearchParams(params)}`, { headers: { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X)" } });
step("ohne Anmeldung führt sie zur Anmeldung", out.status === 200);
const allow = await json(await post("/api/oauth/authorize", { params, allow: true }, { Cookie: chef, Origin: BASE }));
const code = new URL(allow.redirect || "http://x").searchParams.get("code");
step("erlaubt: Rücksprung zu Claude mit Code", Boolean(code) && allow.redirect.startsWith(back));

// 4. Schlüssel
const token = async (body) => json(await fetch(as.token_endpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body) }));
let grant = await token({ grant_type: "authorization_code", code, redirect_uri: back, client_id: reg.client_id, code_verifier: verifier, resource: `${BASE}/api/mcp` });
step("Schlüssel geholt", Boolean(grant.access_token && grant.refresh_token));

// 5. Werkzeuge
let n = 1;
const rpc = async (method, p) => { const r = await post("/api/mcp", { jsonrpc: "2.0", id: ++n, method, params: p }, { Authorization: `Bearer ${grant.access_token}`, Accept: "application/json, text/event-stream", "MCP-Protocol-Version": "2025-06-18" }); return { status: r.status, ...(await json(r)) }; };
const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "Claude", version: "1" } });
step("Verbindung steht", init.result?.serverInfo?.name !== undefined, init.result?.protocolVersion);
const tools = (await rpc("tools/list", {})).result?.tools || [];
step("nirgends der alte Name", !JSON.stringify(tools).includes("schifta"));
step("Werkzeuge da", tools.length > 15, String(tools.length));
const run = async (name, args) => { const r = await rpc("tools/call", { name, arguments: args }); let d = null; try { d = JSON.parse(r.result?.content?.[0]?.text); } catch { /* leer */ } return { data: d, error: Boolean(r.result?.isError) }; };
const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(Date.now() + 86_400_000));
const plan = { forEmail: mate, date: day, startTime: "06:00", endTime: "08:00", title: "Reinigung", label: "Praxis Dr. Sommer" };
const free = await run("schifta_schedule_create", plan);
step("Free: planen wird mit klarem Satz abgelehnt", free.error && /Plus/.test(free.data?.error || ""), free.data?.error);
tarif("team");
const made = await run("schifta_schedule_create", plan);
step("Plus: Einsatz geplant", !made.error, JSON.stringify(made.data).slice(0, 120));

// 6. Alles steht in Stundello
const own = await json(await fetch(`${BASE}/api/schedule`, { headers: { Cookie: lena } }));
step("Lena sieht den Einsatz im Plan", (own.entries || []).some((e) => e.date === day && e.startTime === "06:00"));
step("Am Einsatz steht, dass er über Claude kam", (own.entries || []).some((e) => e.via === "claude"));
const note = await json(await fetch(`${BASE}/api/notifications?box=inbox&limit=20`, { headers: { Cookie: lena } }));
step("Lena hat eine Nachricht bekommen", (note.notifications || []).some((x) => x.plan?.date === day), (note.notifications || []).map((x) => x.title).join(" | "));
const task = await run("stundello_task_create", { forEmail: mate, title: "Fenster", areas: ["Praxis"], date: day });
step("Aufgabe angelegt", !task.error, JSON.stringify(task.data).slice(0, 120));
const act = await json(await fetch(`${BASE}/api/connectors/activity`, { headers: { Cookie: chef } }));
step("Meldung in der App, mit Namen der KI", (act.items || []).some((i) => i.client === "Claude"), (act.items || []).map((i) => i.title).join(" | "));
const proofOf = (act.items || []).find((i) => i.ref?.type === "shift"), todo = (act.items || []).find((i) => i.ref?.type === "task");
step("Nachweis am Einsatz: Person, Tag, verschickt, Prüfnummer", proofOf?.ref?.name === "Lena Kraft" && proofOf.ref.date === day && proofOf.ref.told === true && proofOf.proof?.no > 0 && proofOf.proof?.sum?.length === 12, JSON.stringify({ ref: proofOf?.ref, proof: proofOf?.proof }).slice(0, 200));
step("Nachweis an der Aufgabe", todo?.ref?.told === true && todo.proof?.no > proofOf?.proof?.no);
const inbox = await json(await fetch(`${BASE}/api/notifications?box=inbox&limit=20`, { headers: { Cookie: lena } }));
step("Lena weiß von der Aufgabe", (inbox.notifications || []).some((x) => x.kind === "task.new"));
const lenaActs = await fetch(`${BASE}/api/connectors/activity`, { headers: { Cookie: lena } });
step("Lena sieht nur, was ihre eigene KI getan hat", lenaActs.status === 200 && (await json(lenaActs)).items?.length === 0, String(lenaActs.status));
const conn = await json(await fetch(`${BASE}/api/connectors`, { headers: { Cookie: chef } }));
step("Verbindung steht in den Einstellungen", (conn.tokens || []).some((t) => t.active !== false), JSON.stringify((conn.tokens || []).map((t) => [t.label, t.client, t.active])));
step("Adresse in der App ist diese Adresse", conn.mcpUrl === `${BASE}/api/mcp`, conn.mcpUrl);

// 6b. Ausfall, Urlaub und Nachtrag entscheiden, dazu der Kalender mit Kollegen und Nellos Antwort, wenn der Tarif nicht reicht
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
const kalle = `kalle-${stamp}@test.local`, kalleKey = await person("Kalle Neu", kalle);
await post("/api/company", { action: "join", code: firma.company?.inviteCode }, { Cookie: kalleKey });
const assign = (forEmail, date, startTime, endTime, label = "Kita Sonnenhof") => post("/api/admin/assign", { kind: "schedule", forEmail, date, dates: [date], startTime, endTime, title: "Reinigung", label }, { Cookie: chef });
await assign(mate, today, "00:00", "23:59"); // Lena fehlt heute seit Mitternacht
await assign(kalle, day, "07:00", "09:00", "Praxis Dr. Sommer"); // morgen mit Lena zusammen
const withCrew = (await json(await fetch(`${BASE}/api/schedule?crew=1`, { headers: { Cookie: lena } }))).entries || [];
step("Kalender: Kalle steht bei Lenas Einsatz morgen", withCrew.find((e) => e.date === day)?.crew?.[0]?.name === "Kalle Neu", JSON.stringify(withCrew.find((e) => e.date === day)?.crew));
step("Kalender: heute ist sie allein", !withCrew.find((e) => e.date === today)?.crew);
step("Kalender: ohne Nachfrage bleibt die Antwort wie bisher", !((await json(await fetch(`${BASE}/api/schedule`, { headers: { Cookie: lena } }))).entries || []).some((e) => e.crew));
const missing = await run("stundello_missing_list", {});
const gone = (missing.data?.missing || []).find((m) => m.email === mate);
step("KI sieht, dass Lena fehlt", gone?.stand === "fehlt", JSON.stringify(gone || missing.data));
const cover = await run("stundello_missing_decide", { entryId: gone?.entryId, forEmail: mate, date: today, decision: "ersatz", toEmail: kalle });
step("KI trägt Kalle als Ersatz ein", !cover.error && cover.data?.ersatz === "Kalle Neu", JSON.stringify(cover.data));
step("Kalle hat die Schicht", ((await json(await fetch(`${BASE}/api/schedule`, { headers: { Cookie: kalleKey } }))).entries || []).some((e) => e.date === today));
const plus = (n) => new Date(Date.parse(`${today}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
await post("/api/absences", { kind: "urlaub", from: plus(20), to: plus(22) }, { Cookie: lena });
await post("/api/absences", { kind: "krank", from: plus(5), to: plus(6) }, { Cookie: kalleKey });
const abs = (await run("stundello_absences_list", {})).data;
step("Krank steht nirgends", !/krank/i.test(JSON.stringify(abs)), JSON.stringify(abs).slice(0, 200));
const trip = (abs?.absences || []).find((x) => x.email === mate), ill = (abs?.absences || []).find((x) => x.email === kalle);
const yes = await run("stundello_absence_decide", { absenceId: trip?.id, forEmail: mate, decision: "genehmigt" });
step("KI genehmigt den Urlaub", !yes.error && yes.data?.status === "genehmigt", JSON.stringify(yes.data));
if (ill) step("Krankmeldung entscheidet sie nicht", (await run("stundello_absence_decide", { absenceId: ill.id, forEmail: kalle, decision: "genehmigt" })).error === true);
const late = await post("/api/corrections", { date: plus(-2), startTime: "09:00", endTime: "11:00", label: "Kita Sonnenhof", reason: "Vergessen zu starten" }, { Cookie: lena });
const open = (await run("stundello_corrections_list", {})).data?.corrections || [];
step("KI sieht den offenen Nachtrag", open.length === 1, `${late.status} ${JSON.stringify(open)}`);
const okay = await run("stundello_correction_decide", { correctionId: open[0]?.id, forEmail: mate, date: open[0]?.date, decision: "freigegeben" });
step("KI gibt ihn frei", !okay.error, JSON.stringify(okay.data));
step("Lena weiß Bescheid", ((await json(await fetch(`${BASE}/api/notifications?box=inbox&limit=30`, { headers: { Cookie: lena } }))).notifications || []).filter((x) => /genehmigt|freigegeben|springt/.test(x.title)).length >= 3);
tarif("free");
const nello = async (text, key = chef) => json(await post("/api/ai/ask", { text }, { Cookie: key }));
const wall = await nello("Lege eine Aufgabe für Lena an: Fenster putzen morgen");
step("Free: Nello nennt Plus und schickt die Karten", wall.upgrade === "team" && /geht ab Plus/.test(wall.reply || ""), wall.reply);
const wall2 = await nello("Finde Ersatz für Lena heute");
step("Free: auch beim Ersatz", wall2.upgrade === "team", wall2.reply);
const offer = await json(await fetch(`${BASE}/api/company/tarif`, { headers: { Cookie: chef } }));
step("Regal für den App Store: passende Größe", offer.appstore?.month?.team?.id === "de.stundello.plus.3.monat" && offer.appstore?.year?.ultra?.id === "de.stundello.ultra.10.jahr" && offer.appstore?.aktiv === null, JSON.stringify(offer.appstore));
step("Falscher Beleg schaltet nichts frei", (await post("/api/company/appstore", { beleg: "a.b.c" }, { Cookie: chef })).status === 400);
step("Mitarbeitende dürfen keinen Beleg einreichen", (await post("/api/company/appstore", { beleg: "a.b.c" }, { Cookie: lena })).status === 403);
step("Falsche Meldung an Apples Adresse fällt durch", (await post("/api/billing/appstore", { signedPayload: "x" })).status === 400);
tarif("team");

// 7. Erneuern und trennen
const next = await token({ grant_type: "refresh_token", refresh_token: grant.refresh_token, client_id: reg.client_id });
step("Schlüssel erneuert", Boolean(next.access_token));
grant = next.access_token ? next : grant;
const id = (conn.tokens || [])[0]?.id;
await post("/api/connectors", { action: "token.revoke", id }, { Cookie: chef });
step("getrennt: kein Zugriff mehr", (await rpc("tools/list", {})).status === 401);
console.log(bad ? `${bad} Fehler` : "Alles richtig");
process.exit(bad ? 1 : 0);
