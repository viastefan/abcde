#!/usr/bin/env node
/**
 * Stundello Bündel 13 — Konnektoren & MCP, Prüfsicherheit, Ausgaben:
 *   Registrieren → Firma + Beitritt → Token erzeugen → MCP ohne/mit
 *   falschem Token (401) → initialize + tools/list (8 Tools)
 *   → Aufgabe per MCP anlegen → im Produkt sichtbar → Einsatz per MCP
 *   → Team-Nachricht per MCP → Zeiten per MCP → Kunden-Bericht per MCP
 *   → Dokument sichtbar → Audit enthält mcp.call → Schicht starten/
 *   stoppen → Admin-Protokoll: Kette gültig → (nur mit E2E_DATA_DIR:
 *   Eintrag manipulieren → Kette meldet die Bruchstelle) → Ausgaben
 *   manuell + Scan ohne Schlüssel (ehrlich: keine Erkennung, Beleg da)
 *   → Summen → Steuer-Export CSV/PDF mit Prüf-ID + Hinweis
 *   → BYOK setzen (Schlüssel nie im Klartext zurück) → löschen
 *   → Token widerrufen → MCP 401 → Seiten/Assets erreichbar.
 *
 * Aufruf:  BASE=http://localhost:3113 node scripts/e2e-connectors.mjs
 * Für den Manipulations-Test den Server mit Dateispeicher starten:
 *   SCHIFTA_DATA_BACKEND=file SCHIFTA_DATA_DIR=/tmp/schifta-b13-data \
 *   AUTH_SECRET=<32+ Zeichen> npm run start
 * und E2E_DATA_DIR=/tmp/schifta-b13-data setzen.
 * Exit-Code 0 = alle Schritte bestanden.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const BASE = (process.env.BASE || "http://localhost:3113").replace(/\/$/, "");
const DATA_DIR = process.env.E2E_DATA_DIR || "";
const stamp = Date.now().toString(36);
const EMP = { name: "B13 Anna", email: `b13-anna-${stamp}@test.local`, password: "testpass123" };
const ADM = { name: "B13 Chef", email: `b13-chef-${stamp}@test.local`, password: "testpass123" };
const PHOTO =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

let failures = 0;
function step(name, ok, extra = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures += 1;
}

async function call(cookie, method, path, body) {
  return fetch(`${BASE}${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
}
async function requestCode(email) {
  const res = await fetch(`${BASE}/api/auth/code/request`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  const data = await res.json().catch(() => ({}));
  return data.devCode || "";
}
async function register(user) {
  const code = await requestCode(user.email);
  const res = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: user.name, email: user.email, code }),
  });
  return { status: res.status, cookie: (res.headers.get("set-cookie") || "").split(";")[0] };
}
let rpcId = 0;
async function rpc(token, method, params) {
  rpcId += 1;
  const res = await fetch(`${BASE}/api/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: rpcId, method, params }),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}
async function toolCall(token, name, args) {
  const { status, json } = await rpc(token, "tools/call", { name, arguments: args });
  let data = null;
  try {
    data = JSON.parse(json.result?.content?.[0]?.text || "null");
  } catch {
    data = null;
  }
  return { status, json, data, isError: Boolean(json.result?.isError) };
}
const now = new Date();
const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
const todayStr = `${month}-${String(now.getDate()).padStart(2, "0")}`;

/* 1) Registrieren, Firma, Beitritt */
const regEmp = await register(EMP);
const regAdm = await register(ADM);
step("Registrieren (Admin + Mitarbeiterin)", regEmp.status === 200 && regAdm.status === 200);
const adm = regAdm.cookie;
const emp = regEmp.cookie;
const companyRes = await call(adm, "POST", "/api/company", { action: "create", name: "B13 Reinigung GmbH" });
const companyData = await companyRes.json().catch(() => ({}));
step("Firma anlegen", companyRes.status === 201 && Boolean(companyData.company?.inviteCode));
const joinRes = await call(emp, "POST", "/api/company", { action: "join", code: companyData.company?.inviteCode });
step("Beitritt per Code", joinRes.status === 200);
// KI-Werkzeuge für Aufgaben/Einsätze/Berichte gibt es erst ab Plus: Test-Firma im Dateispeicher hochstufen.
if (DATA_DIR && companyData.company?.id) {
  const cf = join(DATA_DIR, "tmax", "companies", `${companyData.company.id}.json`);
  try { const c = JSON.parse(readFileSync(cf, "utf8")); c.tarif = "team"; writeFileSync(cf, JSON.stringify(c)); } catch {}
}

/* 2) Konnektoren-Status + Token erzeugen */
const connRes = await call(adm, "GET", "/api/connectors");
const conn = await connRes.json().catch(() => ({}));
step(
  "Konnektoren-Status (MCP-Adresse, Master-Prompt, Regel-Modus ehrlich)",
  connRes.status === 200 &&
    typeof conn.mcpUrl === "string" &&
    conn.mcpUrl.endsWith("/api/mcp") &&
    typeof conn.masterPrompt === "string" &&
    conn.masterPrompt.includes("Stundello") &&
    conn.aiMode === "regeln" &&
    conn.byok?.set === false,
);
const tokRes = await call(adm, "POST", "/api/connectors", { action: "token.create", label: "E2E Claude" });
const tokData = await tokRes.json().catch(() => ({}));
const TOKEN = tokData.token;
step(
  "Token erzeugen (Klartext genau einmal, Format schifta_)",
  tokRes.status === 201 && typeof TOKEN === "string" && /^stundello_/.test(TOKEN),
);
const conn2 = await (await call(adm, "GET", "/api/connectors")).json().catch(() => ({}));
step(
  "Token danach nur als Metadaten sichtbar (kein Klartext)",
  (conn2.tokens || []).length === 1 && !JSON.stringify(conn2).includes(TOKEN),
);

/* 3) MCP: Auth-Grenzen */
const noTok = await rpc(null, "tools/list");
step("MCP ohne Token → 401", noTok.status === 401);
const wrongTok = await rpc("schifta_0000000000000000_falsch", "tools/list");
step("MCP mit falschem Token → 401", wrongTok.status === 401);

/* 4) MCP: initialize + tools/list */
const init = await rpc(TOKEN, "initialize", { protocolVersion: "2025-03-26" });
step("MCP initialize", init.status === 200 && init.json.result?.serverInfo?.name === "stundello");
const list = await rpc(TOKEN, "tools/list");
const toolNames = (list.json.result?.tools || []).map((t) => t.name);
step(
  "MCP tools/list enthält die Kernwerkzeuge",
  toolNames.length >= 8 &&
    ["stundello_team_list", "stundello_schedule_list", "stundello_schedule_create", "stundello_tasks_list", "stundello_task_create", "stundello_chat_send", "stundello_times_list", "stundello_report_create"].every((n) => toolNames.includes(n)),
  toolNames.join(", "),
);

/* 5) MCP: Aufgabe anlegen → im Produkt sichtbar */
const taskCall = await toolCall(TOKEN, "schifta_task_create", {
  forEmail: EMP.email,
  title: "E2E MCP Aufgabe Bad putzen",
  areas: ["Klo", "Boden"],
});
if (process.env.DBG) console.log("DBG task", JSON.stringify(taskCall).slice(0,400));
step("MCP Aufgabe anlegen", taskCall.status === 200 && !taskCall.isError && Boolean(taskCall.data?.task?.id));
const tasksRes = await call(emp, "GET", "/api/tasks");
const tasksData = await tasksRes.json().catch(() => ({}));
step(
  "Aufgabe im Produkt sichtbar (Mitarbeiterin)",
  (tasksData.tasks || []).some((t) => t.title === "E2E MCP Aufgabe Bad putzen"),
);

/* 6) MCP: Einsatz anlegen + lesen */
const schedCall = await toolCall(TOKEN, "schifta_schedule_create", {
  forEmail: EMP.email,
  date: todayStr,
  startTime: "08:00",
  endTime: "12:00",
  title: "Fitnessstudio putzen",
  label: "Fitnessstudio",
});
step("MCP Einsatz anlegen", schedCall.status === 200 && !schedCall.isError && Boolean(schedCall.data?.entry?.id));
const schedList = await toolCall(TOKEN, "schifta_schedule_list", { forEmail: EMP.email });
step(
  "MCP Einsätze lesen",
  !schedList.isError && (schedList.data?.entries || []).some((e) => e.title === "Fitnessstudio putzen"),
);

/* 6b) MCP: Vertretung finden, Einsatz verschieben, belegte Zeiten (25.12.2026) */
const entryId = schedCall.data?.entry?.id;
const repl = await toolCall(TOKEN, "schifta_replacement_find", { entryId });
step("MCP Vertretung suchen", !repl.isError && Array.isArray(repl.data?.kandidaten), `${(repl.data?.kandidaten || []).length} Kandidat(en)`);
const moved = await toolCall(TOKEN, "schifta_schedule_move", { entryId, startTime: "09:00", endTime: "13:00" });
step("MCP Einsatz verschieben (Uhrzeit)", !moved.isError && moved.data?.entry?.startTime === "09:00" && moved.data?.vorher?.startTime === "08:00");
const movedTo = await toolCall(TOKEN, "schifta_schedule_move", { entryId, toEmail: ADM.email });
const admList = await toolCall(TOKEN, "schifta_schedule_list", { forEmail: ADM.email });
step("MCP Einsatz umbesetzen", !movedTo.isError && (admList.data?.entries || []).some((e) => e.id === entryId));
await toolCall(TOKEN, "schifta_schedule_move", { entryId, toEmail: EMP.email, startTime: "08:00", endTime: "12:00" });
const same = await toolCall(TOKEN, "schifta_schedule_move", { entryId });
step("MCP Verschieben ohne Änderung wird abgelehnt", same.isError === true);
const farDay = new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10);
const busy = await toolCall(TOKEN, "schifta_busy_set", { blocks: [{ date: farDay }] });
step("MCP belegte Zeit eintragen (ganzer Tag)", !busy.isError && busy.data?.gespeichert?.[0]?.belegt === "ganzer Tag", JSON.stringify(busy.data).slice(0, 160));
const busyPart = await toolCall(TOKEN, "schifta_busy_set", { blocks: [{ date: farDay, startTime: "10:00", endTime: "11:00" }] });
step("MCP belegte Zeit bleibt ganzer Tag beim Zusammenführen", !busyPart.isError && busyPart.data?.gespeichert?.[0]?.belegt === "ganzer Tag");
const cleared = await toolCall(TOKEN, "schifta_busy_clear", { date: farDay });
step("MCP belegte Zeit entfernen", !cleared.isError && cleared.data?.entfernt === 1);

/* 7) MCP: Team-Nachricht → für die Mitarbeiterin sichtbar */
const chatCall = await toolCall(TOKEN, "schifta_chat_send", {
  toEmail: EMP.email,
  body: "E2E Hallo vom MCP-Test",
});
step("MCP Team-Nachricht schicken", chatCall.status === 200 && !chatCall.isError);
const chatRes = await call(emp, "GET", `/api/chat?with=${encodeURIComponent(ADM.email)}`);
const chatData = await chatRes.json().catch(() => ({}));
step(
  "Nachricht im Produkt sichtbar",
  (chatData.messages || []).some((m) => (m.body || "").includes("E2E Hallo vom MCP-Test")),
);

/* 8) Schicht per API starten/stoppen (Protokoll-Ereignisse) */
await call(adm, "POST", "/api/company", { action: "site.add", name: "Fitnessstudio", lat: 48.137, lng: 11.575, radiusM: 200 });
const startRes = await call(emp, "POST", "/api/shifts", { label: "Fitnessstudio", geo: { lat: 48.137, lng: 11.575, accuracy: 18 } });
const startData = await startRes.json().catch(() => ({}));
if (process.env.DBG) console.log("DBG start", startRes.status, JSON.stringify(startData).slice(0,300));
step("Schicht starten", startRes.status === 201 && startData.shift?.status === "running");
const stopRes = await call(emp, "PATCH", "/api/shifts", {
  id: startData.shift?.id,
  action: "stop",
  geo: { lat: 48.137, lng: 11.575, accuracy: 20 },
});
const stopData = await stopRes.json().catch(() => ({}));
step("Schicht stoppen", stopRes.status === 200 && stopData.shift?.status === "done");

/* 9) MCP: Zeiten + Kunden-Bericht */
const timesCall = await toolCall(TOKEN, "schifta_times_list", { month });
step("MCP Zeiten abrufen", !timesCall.isError && Array.isArray(timesCall.data?.rows));
/* 9b) MCP: Objekte, Live-Stand, Abwesenheiten (19.12.2026) */
const sitesCall = await toolCall(TOKEN, "schifta_sites_list", {});
step("MCP Objekte lesen", !sitesCall.isError && Array.isArray(sitesCall.data?.sites));
const liveCall = await toolCall(TOKEN, "schifta_live", {});
step("MCP Live-Stand lesen", !liveCall.isError && Array.isArray(liveCall.data?.working), `${liveCall.data?.working?.length} im Einsatz`);
const far = new Date(Date.now() + 60 * 86400_000).toISOString().slice(0, 10);
const absCall = await toolCall(TOKEN, "schifta_absence_request", { kind: "urlaub", from: far, note: "E2E" });
step("MCP Urlaub beantragen", !absCall.isError && absCall.data?.status === "beantragt", absCall.data?.id || JSON.stringify(absCall.data || {}).slice(0, 160));
const absBad = await toolCall(TOKEN, "schifta_absence_request", { kind: "krank", from: far });
step("MCP lehnt Krankmeldung ab (nur in der App)", Boolean(absBad.isError));
const absList = await toolCall(TOKEN, "schifta_absences_list", {});
step("MCP Abwesenheiten lesen: Antrag ist da", !absList.isError && (absList.data?.absences || []).some((x) => x.id === absCall.data?.id));
const reportCall = await toolCall(TOKEN, "schifta_report_create", { month, label: "Fitnessstudio" });
step(
  "MCP Kunden-Bericht erzeugen (mit Prüf-ID)",
  !reportCall.isError && Boolean(reportCall.data?.documentId) && Boolean(reportCall.data?.pruefId),
  reportCall.data?.pruefId || "",
);
const docsRes = await call(adm, "GET", "/api/documents");
const docsData = await docsRes.json().catch(() => ({}));
step(
  "Bericht als Dokument sichtbar (Titel trägt Prüf-ID)",
  (docsData.documents || []).some((d) => (d.title || "").includes("Prüf-ID")),
);

/* 10) Audit enthält die MCP-Aktionen */
const auditRes = await call(adm, "GET", "/api/admin/audit");
const auditData = await auditRes.json().catch(() => ({}));
step(
  "Audit-Log enthält mcp.call",
  auditRes.status === 200 && (auditData.entries || []).some((e) => e.action === "mcp.call"),
);

/* 11) Admin-Protokoll: Kette gültig, Schicht mit Prüfsumme */
const protoRes = await call(adm, "GET", `/api/admin/protocol?month=${month}`);
const proto = await protoRes.json().catch(() => ({}));
step(
  "Protokoll: Kette gültig + Einträge vorhanden",
  protoRes.status === 200 && proto.chain?.valid === true && proto.chain?.count >= 5,
  `Einträge: ${proto.chain?.count ?? "—"}`,
);
step(
  "Protokoll: Schicht mit Version + Prüfsumme + Start-Orten",
  (proto.shifts || []).some((s) => s.version >= 1 && typeof s.digest === "string" && s.startGeo),
);

/* 12) Ausgaben: manuell anlegen + Summen */
const expRes = await call(adm, "POST", "/api/admin/expenses", {
  amount: "12,50",
  category: "putzmittel",
  date: todayStr,
  merchant: "E2E Drogerie",
  note: "Handseife",
});
const expData = await expRes.json().catch(() => ({}));
step("Ausgabe manuell anlegen", expRes.status === 201 && expData.expense?.amount === 12.5);
const expList = await (await call(adm, "GET", `/api/admin/expenses?month=${month}`)).json().catch(() => ({}));
step(
  "Ausgaben-Liste + Kategorie-Summen",
  expList.totals?.total === 12.5 && expList.totals?.byCategory?.some((c) => c.category === "putzmittel" && c.total === 12.5),
);

/* 13) Bon-Scan ohne Schlüssel: ehrlich keine Erkennung, Beleg liegt bei */
const scanRes = await call(adm, "POST", "/api/admin/expenses/scan", { image: PHOTO });
const scan = await scanRes.json().catch(() => ({}));
step(
  "Bon-Scan ohne KI-Schlüssel: available=false, Beleg gespeichert, Entwurf leer",
  scanRes.status === 200 &&
    scan.available === false &&
    typeof scan.receiptUrl === "string" &&
    scan.receiptUrl.length > 0 &&
    scan.draft?.amount === null,
);
const exp2Res = await call(adm, "POST", "/api/admin/expenses", {
  amount: 7.99,
  category: "fahrtkosten",
  date: todayStr,
  merchant: "E2E Tankstelle",
  receiptUrl: scan.receiptUrl,
});
step("Ausgabe aus Scan-Entwurf korrigiert gespeichert (mit Beleg)", exp2Res.status === 201 && Boolean((await exp2Res.json().catch(() => ({}))).expense?.receiptUrl));
const expList2 = await (await call(adm, "GET", `/api/admin/expenses?month=${month}`)).json().catch(() => ({}));
step("Ausgaben-Summe nach Scan-Eintrag = 20,49", expList2.totals?.total === 20.49, `Summe: ${expList2.totals?.total}`);

/* 14) Steuer-Export: CSV + PDF mit Prüfvermerk, Prüf-ID, Ausgabe, Hinweis */
const taxCsvRes = await call(adm, "GET", `/api/admin/tax-export?month=${month}&format=csv`);
const taxCsv = await taxCsvRes.text();
step(
  "Steuer-Export CSV (Ausgabe + Disclaimer + Prüf-ID)",
  taxCsvRes.status === 200 &&
    taxCsv.includes("E2E Drogerie") &&
    taxCsv.includes("keine Steuererklärung") &&
    taxCsv.includes("Prüf-ID:"),
);
const taxPdfRes = await call(adm, "GET", `/api/admin/tax-export?month=${month}&format=pdf`);
const taxPdfBuf = Buffer.from(await taxPdfRes.arrayBuffer());
step("Steuer-Export PDF (%PDF)", taxPdfRes.status === 200 && taxPdfBuf.subarray(0, 5).toString() === "%PDF-");

/* 15) Lohn-Export trägt Prüfvermerk */
const payCsvRes = await call(adm, "GET", `/api/admin/payroll/export?month=${month}&format=csv`);
const payCsv = await payCsvRes.text();
step("Lohn-Export CSV mit Prüfvermerk + Prüf-ID", payCsvRes.status === 200 && payCsv.includes("Prüfvermerk") && payCsv.includes("Prüf-ID:"));

/* 16) BYOK: setzen (nie Klartext zurück), Status maskiert, löschen */
const FAKE_KEY = "sk-ant-e2e-fake-key-1234567890abcdef";
const byokRes = await call(adm, "POST", "/api/connectors", { action: "byok.set", key: FAKE_KEY });
const byokText = await byokRes.text();
step("BYOK setzen — Antwort ohne Schlüssel-Klartext", byokRes.status === 200 && !byokText.includes(FAKE_KEY));
const conn3 = await (await call(adm, "GET", "/api/connectors")).json().catch(() => ({}));
step(
  "BYOK-Status maskiert (nur Endung), KI-Modus = eigener Schlüssel",
  conn3.byok?.set === true && conn3.byok?.hint === "cdef" && conn3.aiMode === "eigener-schluessel" && !JSON.stringify(conn3).includes(FAKE_KEY),
);
const askRes = await call(adm, "POST", "/api/ai/ask", { text: "Hallo" });
step(
  "App-KI mit (Fake-)Schlüssel: kein Regel-Modus, ehrlicher Fehler statt Fake-Antwort",
  askRes.status === 502,
  `Status ${askRes.status}`,
);
const byokDel = await call(adm, "POST", "/api/connectors", { action: "byok.delete" });
const conn4 = await (await call(adm, "GET", "/api/connectors")).json().catch(() => ({}));
step("BYOK löschen → zurück im Regel-Modus", byokDel.status === 200 && conn4.byok?.set === false && conn4.aiMode === "regeln");

/* 17) Manipulations-Test (nur mit Datei-Backend) */
if (DATA_DIR) {
  const protoDir = join(DATA_DIR, "tmax", "protocol");
  const scopes = readdirSync(protoDir);
  // Die eigene Firma, nicht irgendeine: in der Ablage können mehrere liegen.
  const firm = (await (await call(adm, "GET", "/api/company")).json().catch(() => ({}))).company?.id;
  const scopeDir = join(protoDir, scopes.find((s) => firm && s.includes(firm)) || scopes[0]);
  const files = readdirSync(scopeDir).filter((f) => /^\d+\.json$/.test(f)).sort();
  const victim = join(scopeDir, files[0]);
  const entry = JSON.parse(readFileSync(victim, "utf8"));
  entry.summary = "MANIPULIERT im E2E-Test";
  writeFileSync(victim, JSON.stringify(entry, null, 2));
  const proto2Res = await call(adm, "GET", `/api/admin/protocol?month=${month}`);
  const proto2 = await proto2Res.json().catch(() => ({}));
  step(
    "Manipulation erkannt: Kette meldet die Bruchstelle",
    proto2.chain?.valid === false && proto2.chain?.brokenSeq === entry.seq,
    `Bruch bei Seq ${proto2.chain?.brokenSeq}`,
  );
} else {
  console.log("SKIP  Manipulations-Test (E2E_DATA_DIR nicht gesetzt)");
}

/* 18) Token widerrufen → MCP 401 */
const revokeRes = await call(adm, "POST", "/api/connectors", { action: "token.revoke", id: conn2.tokens?.[0]?.id });
step("Token widerrufen", revokeRes.status === 200);
const afterRevoke = await rpc(TOKEN, "tools/list");
step("MCP nach Widerruf → 401", afterRevoke.status === 401);

/* 19) Seiten + Assets */
const appRes = await fetch(`${BASE}/app`);
step("App-Seite erreichbar", appRes.status === 200);
const glyphRes = await fetch(`${BASE}/connectors/claude-glyph.png`);
step(
  "Claude-Glyphe als Asset ausgeliefert",
  glyphRes.status === 200 && (glyphRes.headers.get("content-type") || "").includes("image/png"),
);
const homeRes = await fetch(`${BASE}/`);
step("Startseite erreichbar (Vertrauens-Sektion baut der Website-Strang)", homeRes.status === 200);
const vglRes = await fetch(`${BASE}/vergleich`);
const vglHtml = await vglRes.text();
step("Vergleichs-Seite erreichbar (Text baut der Website-Strang)", vglRes.status === 200 && vglHtml.length > 1000);

console.log(failures === 0 ? "\nALLE SCHRITTE BESTANDEN" : `\n${failures} SCHRITT(E) FEHLGESCHLAGEN`);
process.exit(failures === 0 ? 0 : 1);
