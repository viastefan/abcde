#!/usr/bin/env node
import { randomUUID } from "node:crypto";
/**
 * Stundello Kernfluss-Test (E2E über die echte API, kein Mock):
 *   Registrieren → Login → Schicht starten → Story-Moment (Foto + Notiz)
 *   → Stopp → Planen → Bericht (Zeiten-PDF mit Session-Story) → Vertrag
 *   → Rechnung + Rechnungs-PDF → Firma anlegen → Beitritt per Code
 *   → Admin-Zuweisung → Aufgabe mit Bereichen → Bereiche abhaken
 *   → Fortschritt + Audit-Log → System-Status → Einladungslinks
 *   → Lead-Herkunft (Registrierung/Beitritt + Bereinigung)
 *   → Putzpläne (Plan je Objekt → Einsätze + Aufgaben in der
 *     Heute-Ansicht der Arbeitskraft, Idempotenz, Pausieren)
 *   → Bündel 3: Rollen-Modell ohne Auswahl (direkt = Admin, Beitritt
 *     nur per Einladung), Team-Chat, Materialbestellung mit Status,
 *     Formulare (Vorlage übernehmen + ausfüllen), genehmigte
 *     Abwesenheit blockt Plan-Tage, Team-Kalender mit planId,
 *     Pausen als eigene Einträge + getrennte Summen (Worker/Admin/PDF),
 *     Mitarbeiter-Zugang per Identifikationsnummer + vorläufigem
 *     Passwort (Login → Zwang zum eigenen Passwort → Reset).
 *   → Bündel 10: Zeit-Nachtrag (Einreichen → Ablehnung mit Hinweis →
 *     Freigabe → Schicht „nachgetragen" in Stundenzettel + PDF),
 *     Geräte (Anlegen/Zustand/Wartung, Sichtbarkeit, Rechte),
 *     Dokumente (Upload, Freigabe-Sichtbarkeit, Rechte, Typ-Schutz),
 *     Material-Kategorien (Speichern, Standard, Admin-Filter),
 *     Profil + Datenschutz (Name ändern, Übersicht, Export).
 *   → Bündel 11: Pausen-Starts speichern Standorte, Objekt-Adresse,
 *     Admin-Live-Übersicht (aktive Schichten mit Objekt-Abgleich),
 *     Admin-Zeiten + CSV/PDF-Exporte mit allen Start-Standorten.
 *   → Abschnitt 75: Konten, Rollen und Rechte (zwei Firmen, Angriffe über die
 *     API: Leitungs-Funktionen, fremde IDs, Einladungen, Entfernen, Löschen).
 *
 * Aufruf:  BASE=http://localhost:3109 node scripts/e2e-core-flow.mjs
 * Erwartet einen laufenden Server (npm run build && npm run start).
 * Exit-Code 0 = alle Schritte bestanden.
 */
const BASE = (process.env.BASE || "http://localhost:3109").replace(/\/$/, "");
const stamp = Date.now().toString(36);
const EMP = { name: "E2E Anna", email: `e2e-anna-${stamp}@test.local`, password: "testpass123" };
const ADM = { name: "E2E Chef", email: `e2e-chef-${stamp}@test.local`, password: "testpass123" };
const PHOTO =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

let failures = 0;
const lastCalls = [];
function step(name, ok, extra = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) {
    failures += 1;
    if (process.env.DBG) for (const c of lastCalls.slice(-2)) console.log(`      ↳ ${c}`);
  }
}

async function call(cookie, method, path, body) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (process.env.DBG) {
    const txt = await res.clone().text().catch(() => "");
    lastCalls.push(`${method} ${path} → ${res.status} ${txt.slice(0, 160).replace(/\s+/g, " ")}`);
    if (lastCalls.length > 6) lastCalls.shift();
  }
  return res;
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
    body: JSON.stringify({ name: user.name, email: user.email, code, source: user.source }),
  });
  return { status: res.status, cookie: (res.headers.get("set-cookie") || "").split(";")[0] };
}
/** Code-Login für bestehende Konten (passwortlos, Stefan 14:26 Uhr). */
async function codeLogin(email) {
  const code = await requestCode(email);
  const res = await fetch(`${BASE}/api/auth/code/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, code }),
  });
  return { status: res.status, cookie: (res.headers.get("set-cookie") || "").split(";")[0] };
}
const today = new Date();
const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/* 1) Registrieren (Mitarbeiterin + Admin) */
const regEmp = await register(EMP);
step("Registrieren Mitarbeiterin", regEmp.status === 200 && regEmp.cookie.includes("tmax_session"));
const regAdm = await register(ADM);
step("Registrieren Admin", regAdm.status === 200 && regAdm.cookie.includes("tmax_session"));
let emp = regEmp.cookie;
const adm = regAdm.cookie;

/* 1b) Rollen-Modell (Bündel 3): Es gibt KEINE Rollen-Auswahl mehr —
   eine direkte Registrierung ist immer Firmen-Inhaber (Admin-Rolle,
   Aufgaben-Scope „all"); Mitarbeiter wird man nur per Einladung. */
const preJoinTasks = await (await call(emp, "GET", "/api/tasks")).json().catch(() => ({}));
step(
  "Direkte Registrierung = Firmen-Inhaber (keine Rollen-Auswahl)",
  preJoinTasks.scope === "company",
  `Scope vor Beitritt: ${preJoinTasks.scope}`,
);

/* 2) Schichtstart: Schicht starten */
const startRes = await call(emp, "POST", "/api/shifts", { label: "Fitnessstudio", geo: { lat: 48.137, lng: 11.575, accuracy: 18 } });
const startData = await startRes.json().catch(() => ({}));
step("Schicht starten", startRes.status === 201 && startData.shift?.status === "running");
const shiftId = startData.shift?.id;

/* 3) Story-Moment mit Foto + Notiz + Standort */
const storyRes = await call(emp, "PATCH", "/api/shifts", {
  id: shiftId,
  action: "addStory",
  note: "Spiegel im Eingangsbereich gesprungen",
  photo: PHOTO,
  geo: { lat: 48.137, lng: 11.575, accuracy: 18 },
});
const storyData = await storyRes.json().catch(() => ({}));
const moment = storyData.shift?.story?.[0];
step(
  "Story-Moment gespeichert",
  storyRes.status === 200 && Boolean(moment?.note && moment?.photoUrl && moment?.geo && moment?.at),
);

/* 4) Schicht stoppen */
// Abrechenbar ist erst ab einer Minute Nettozeit (Rechnung ohne Arbeitszeit gibt es nicht).
await new Promise((r) => setTimeout(r, 61_500));
const stopRes = await call(emp, "PATCH", "/api/shifts", { id: shiftId, action: "stop", geo: { lat: 48.137, lng: 11.575, accuracy: 20 } });
let stopData = await stopRes.json().catch(() => ({}));
step("Schicht stoppen", stopRes.status === 200 && stopData.shift?.status === "done" && Boolean(stopData.shift?.endAt));

/* 5) Planen: eigener Einsatz */
const planRes = await call(emp, "POST", "/api/schedule", {
  date: day(today),
  startTime: "08:00",
  endTime: "16:00",
  title: "Fitnessstudio putzen",
  label: "Fitnessstudio",
});
step("Einsatz planen", planRes.status === 201);

/* 6) Bericht: Zeiten-PDF enthält die Session-Story */
const pdfRes = await fetch(`${BASE}/api/export?format=pdf`, { headers: { Cookie: emp } });
const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
let pdfText = "";
{
  // pdf-lib schreibt Text als Hex-Strings in (ggf. komprimierten) Streams.
  const { inflateSync } = await import("zlib");
  const raw = pdfBuf.toString("latin1");
  const chunks = [raw];
  let idx = 0;
  while (true) {
    const s = raw.indexOf("stream", idx);
    if (s < 0) break;
    const startAt = s + 6 + (raw[s + 6] === "\r" ? 2 : 1);
    const end = raw.indexOf("endstream", startAt);
    if (end < 0) break;
    try {
      chunks.push(inflateSync(pdfBuf.subarray(startAt, end)).toString("latin1"));
    } catch { /* unkomprimierter Stream */ }
    idx = end + 9;
  }
  const joined = chunks.join("\n");
  pdfText = [...joined.matchAll(/<([0-9a-fA-F]+)>\s*Tj/g)]
    .map((m) => Buffer.from(m[1], "hex").toString("latin1"))
    .join(" ");
}
step(
  "Bericht (Zeiten-PDF) mit Session-Story",
  pdfRes.status === 200 && pdfBuf.subarray(0, 5).toString() === "%PDF-" && pdfText.includes("Unterwegs festgehalten") && pdfText.includes("Spiegel"),
);

/* 7) Vertrag anlegen */
const contractRes = await call(emp, "POST", "/api/contracts", { client: "Fitnessstudio Landshut", hourlyRate: 30 });
const contractData = await contractRes.json().catch(() => ({}));
step("Vertrag anlegen", contractRes.status === 201 && Boolean(contractData.contract?.id));

/* 8) Rechnung erzeugen + Rechnungs-PDF */
const invRes = await call(emp, "POST", "/api/invoices", {
  contractId: contractData.contract?.id,
  from: day(today),
  to: day(today),
});
const invData = await invRes.json().catch(() => ({}));
if (process.env.DBG) console.log("DBG inv", invRes.status, JSON.stringify(invData).slice(0,300));
step("Rechnung erzeugen", invRes.status === 201 && /^RE-\d{4}-\d{3}$/.test(invData.invoice?.number || ""));
const invPdfRes = await fetch(`${BASE}/api/invoices/pdf?id=${invData.invoice?.id}`, { headers: { Cookie: emp } });
const invPdfBuf = Buffer.from(await invPdfRes.arrayBuffer());
step("Rechnungs-PDF", invPdfRes.status === 200 && invPdfBuf.subarray(0, 5).toString() === "%PDF-");

/* 8b) Rechnungsnummern bleiben nach dem Löschen eindeutig */
const inv2Res = await call(emp, "POST", "/api/invoices", {
  contractId: contractData.contract?.id,
  from: day(today),
  to: day(today),
});
const inv2Data = await inv2Res.json().catch(() => ({}));
await call(emp, "PATCH", "/api/invoices", { id: invData.invoice?.id, action: "delete" });
const inv3Res = await call(emp, "POST", "/api/invoices", {
  contractId: contractData.contract?.id,
  from: day(today),
  to: day(today),
});
const inv3Data = await inv3Res.json().catch(() => ({}));
step(
  "Rechnungsnummern eindeutig trotz Löschung",
  inv2Res.status === 201 &&
    inv3Res.status === 201 &&
    inv2Data.invoice?.number !== inv3Data.invoice?.number &&
    inv3Data.invoice?.number !== invData.invoice?.number,
  `${invData.invoice?.number} → gelöscht → ${inv2Data.invoice?.number}, ${inv3Data.invoice?.number}`,
);

/* 8c) CSV-Export der Zeiten */
const csvRes = await fetch(`${BASE}/api/export?format=csv&from=${day(today)}&to=${day(today)}`, { headers: { Cookie: emp } });
const csvText = await csvRes.text();
step("Zeiten-Export (CSV)", csvRes.status === 200 && csvText.includes("Datum") && csvText.includes("Netto"));

/* 8d) Wochenbericht ohne Mail-Schlüssel: ehrlich „ausstehend" (503) */
const weeklyRes = await call(emp, "POST", "/api/reports/weekly");
step(
  "Wochenbericht ohne Mail-Schlüssel ehrlich blockiert",
  weeklyRes.status === 503,
  `Status ${weeklyRes.status} (mit RESEND_API_KEY würde er senden)`,
);

/* 8e) OAuth-Start ohne Zugangsdaten: ehrliche Rückleitung statt Fake-Login */
const oauthRes = await fetch(`${BASE}/api/auth/oauth/google`, { redirect: "manual" });
const oauthLoc = oauthRes.headers.get("location") || "";
step(
  "Google-OAuth ohne Konfiguration leitet ehrlich zurück",
  (oauthRes.status === 302 || oauthRes.status === 307) && oauthLoc.includes("oauth=google-off"),
  oauthLoc,
);

/* 9) Firma: Admin legt an, Mitarbeiterin tritt per Code bei */
const assignBefore = await call(adm, "POST", "/api/admin/assign", {
  kind: "schedule",
  forEmail: EMP.email,
  dates: [day(today)],
  startTime: "08:00",
  title: "Zu früh",
});
step("Zuweisung ohne Firma wird abgelehnt", assignBefore.status === 400);
const companyRes = await call(adm, "POST", "/api/company", { action: "create", name: "E2E Reinigung GmbH" });
const companyData = await companyRes.json().catch(() => ({}));
step(
  "Firma anlegen + Einladungs-Code",
  companyRes.status === 201 && companyData.company?.name === "E2E Reinigung GmbH" && /^[A-Z2-9]{6}$/.test(companyData.company?.inviteCode || ""),
  `Code: ${companyData.company?.inviteCode || "—"}`,
);
// Punkte und Belohnungen sind in einer neuen Firma aus, bis die Leitung sie einschaltet (02.01.2027). Der Ablauf unten
// (Abschnitt 72) rechnet mit Punkten, also schaltet die Leitung sie hier ein.
const gameStart = await (await call(adm, "GET", "/api/game/admin")).json().catch(() => ({}));
step("Spiel: in einer neuen Firma aus, bis die Leitung es einschaltet", gameStart.settings?.enabled === false);
const gameOn = await call(adm, "POST", "/api/game/admin", { action: "settings", settings: { enabled: true } });
step("Spiel: Leitung schaltet Belohnungen ein", gameOn.status === 200 && (await gameOn.json().catch(() => ({}))).settings?.enabled === true);
// Eine Schicht braucht seit Dezember ein Objekt: Grund-Objekt für den ganzen Ablauf (liegt am Test-Standort, 300 m Radius).
await call(adm, "POST", "/api/company", { action: "site.add", name: "E2E Grundobjekt", lat: 48.137, lng: 11.575, radiusM: 300 });
// Rechnungen, Material, Einteilung u. a. gibt es erst ab Plus/Ultra: Test-Firma im Dateispeicher hochstufen.
if (process.env.E2E_DATA_DIR && companyData.company?.id) {
  const { readFileSync: rf, writeFileSync: wf } = await import("node:fs");
  const cf = `${process.env.E2E_DATA_DIR}/tmax/companies/${companyData.company.id}.json`;
  try { const c = JSON.parse(rf(cf, "utf8")); c.tarif = "ultra"; wf(cf, JSON.stringify(c)); } catch {}
}
const joinWrong = await call(emp, "POST", "/api/company", { action: "join", code: "XXXXXX" });
step("Beitritt mit falschem Code wird abgelehnt", joinWrong.status === 404);
const joinRes = await call(emp, "POST", "/api/company", { action: "join", code: companyData.company?.inviteCode });
const joinData = await joinRes.json().catch(() => ({}));
step("Beitritt per Code", joinRes.status === 200 && joinData.company?.name === "E2E Reinigung GmbH");
// Der Beitritt setzt die Mitarbeiter-Rolle — die Antwort trägt die
// frische Session (Rolle „solo"), die der Test ab hier nutzt.
emp = (joinRes.headers.get("set-cookie") || "").split(";")[0] || emp;

/* 9a) Standort-Pflicht beim Schichtstart (22.12.2026): Vorgabe an, gilt für Angestellte, nicht für die Leitung; die Leitung schaltet sie ab. */
{
  const co = async (c) => (await (await call(c, "GET", "/api/company")).json().catch(() => ({}))).company || {};
  const w1 = await co(emp);
  const a1 = await co(adm);
  step("Standort-Pflicht: Vorgabe an, gilt für die Angestellte", w1.locationRequired === true && w1.mustLocate === true);
  step("Standort-Pflicht: gilt nicht für die Leitung", a1.locationRequired === true && a1.mustLocate === false);
  const deny = await call(emp, "POST", "/api/company", { action: "update", locationRequired: false });
  step("Standort-Pflicht: Angestellte kann sie nicht abschalten", deny.status === 403 && (await co(emp)).mustLocate === true);
  const off = await call(adm, "POST", "/api/company", { action: "update", locationRequired: false });
  const w2 = await co(emp);
  step("Standort-Pflicht: Leitung schaltet ab", off.status === 200 && w2.locationRequired === false && w2.mustLocate === false);
  const on = await call(adm, "POST", "/api/company", { action: "update", locationRequired: true });
  step("Standort-Pflicht: Leitung schaltet wieder an", on.status === 200 && (await co(emp)).mustLocate === true);
}
/* 9b) Was vor dem Beitritt lief, gehört nicht zur Firma (Trennung zwischen Arbeitgebern, 31.12.2026). Ab hier zählt eine Schicht in der Firma. */
{
  const seen = async () => (((await (await call(adm, "GET", "/api/admin/times")).json().catch(() => ({}))).times) || []).map((x) => x.id);
  step("Zeiten vor dem Beitritt sieht die Firma nicht", !(await seen()).includes(stopData.shift?.id));
  const geo = { lat: 48.137, lng: 11.575, accuracy: 18 };
  const s = await (await call(emp, "POST", "/api/shifts", { label: "Fitnessstudio", geo })).json().catch(() => ({}));
  await new Promise((ok) => setTimeout(ok, 61_500));
  stopData = await (await call(emp, "PATCH", "/api/shifts", { id: s.shift?.id, action: "stop", geo })).json().catch(() => ({}));
  await call(emp, "POST", "/api/schedule", { date: day(today), startTime: "08:00", endTime: "16:00", title: "Fitnessstudio putzen", label: "Fitnessstudio" });
  step("Zeit nach dem Beitritt sieht die Firma", (await seen()).includes(stopData.shift?.id));
}
const postJoinTasks = await (await call(emp, "GET", "/api/tasks")).json().catch(() => ({}));
step(
  "Beitritt per Einladung macht die Arbeitskraft (Scope „own“)",
  postJoinTasks.scope === "own",
  `Scope nach Beitritt: ${postJoinTasks.scope}`,
);
const overviewRes = await call(adm, "GET", "/api/admin/overview");
const overviewData = await overviewRes.json().catch(() => ({}));
step(
  "Team-Übersicht zeigt die Firma + Mitglieder",
  overviewRes.status === 200 &&
    overviewData.company?.name === "E2E Reinigung GmbH" &&
    (overviewData.members || []).some((m) => m.email === EMP.email) &&
    (overviewData.members || []).some((m) => m.email === ADM.email),
);

/* 10) Admin-Zuweisung (Composer-Pfad) + Audit-Log */
const assignRes = await call(adm, "POST", "/api/admin/assign", {
  kind: "schedule",
  forEmail: EMP.email,
  dates: [day(today)],
  startTime: "08:00",
  endTime: "16:00",
  title: "Schicht Fitnessstudio",
  label: "Fitnessstudio",
});
step("Admin-Zuweisung", assignRes.status === 201);
const auditRes = await call(adm, "GET", "/api/admin/audit");
const auditData = await auditRes.json().catch(() => ({}));
step(
  "Audit-Log führt die Zuweisung",
  auditRes.status === 200 && (auditData.entries || []).some((e) => e.targetEmail === EMP.email && e.action === "schedule.create"),
);
const auditDenied = await call(emp, "GET", "/api/admin/audit");
step("Audit-Log für Mitarbeiter gesperrt", auditDenied.status === 403);

/* 11) Aufgabe mit Bereichen: erstellen → abhaken → Fortschritt */
const taskRes = await call(adm, "POST", "/api/tasks", {
  title: "Bad putzen",
  forEmail: EMP.email,
  date: day(today),
  areas: [{ label: "Klo" }, { label: "Waschbecken" }, { label: "Boden" }],
});
const taskData = await taskRes.json().catch(() => ({}));
const task = taskData.task;
step(
  "Aufgabe mit Bereichen + Icons erstellt",
  taskRes.status === 201 &&
    task?.areas?.length === 3 &&
    task.areas[0].icon === "klo" &&
    task.areas[1].icon === "waschbecken" &&
    task.areas[2].icon === "boden",
);
// Bündel 3: Aufgaben erstellen ist eine volle Schnellzugriff-Funktion —
// die Arbeitskraft darf eigene Aufgaben anlegen, aber keine für andere.
const empOwnTaskRes = await call(emp, "POST", "/api/tasks", {
  title: "Eigene Aufgabe der Mitarbeiterin",
  date: day(today),
  areas: [{ label: "Klo" }],
});
step("Mitarbeiterin erstellt eine eigene Aufgabe", empOwnTaskRes.status === 201);
const empTaskDenied = await call(emp, "POST", "/api/tasks", {
  title: "Fremdzuweisung",
  forEmail: ADM.email,
  date: day(today),
  areas: [{ label: "Klo" }],
});
const empTaskDeniedData = await empTaskDenied.json().catch(() => ({}));
step(
  "Mitarbeiterin kann keine Aufgabe für andere erstellen (Zuweisung wird auf sie selbst erzwungen)",
  empTaskDenied.status === 201 && empTaskDeniedData.task?.forEmail === EMP.email,
  `forEmail: ${empTaskDeniedData.task?.forEmail || "—"}`,
);
const empTasksRes = await call(emp, "GET", "/api/tasks");
const empTasksData = await empTasksRes.json().catch(() => ({}));
const myTask = (empTasksData.tasks || []).find((t) => t.id === task?.id);
step("Mitarbeiterin sieht ihre Aufgabe", Boolean(myTask) && myTask.areas.every((a) => !a.done));
const progressOf = (t) => `${t.areas.filter((a) => a.done).length}/${t.areas.length}`;
let toggleRes = await call(emp, "PATCH", "/api/tasks", { id: task.id, action: "toggle", areaId: task.areas[0].id, done: true });
let toggleData = await toggleRes.json().catch(() => ({}));
step(
  "Bereich 1 abgehakt — Fortschritt 1/3, Aufgabe offen",
  toggleRes.status === 200 && progressOf(toggleData.task) === "1/3" && !toggleData.task.completedAt,
);
toggleRes = await call(emp, "PATCH", "/api/tasks", {
  id: task.id,
  action: "toggle",
  areaId: task.areas[1].id,
  done: true,
  note: "Spiegel auch gleich mitgemacht",
});
toggleData = await toggleRes.json().catch(() => ({}));
step(
  "Bereich 2 abgehakt + Notiz — Fortschritt 2/3",
  toggleRes.status === 200 && progressOf(toggleData.task) === "2/3" && toggleData.task.areas[1].note === "Spiegel auch gleich mitgemacht",
);
toggleRes = await call(emp, "PATCH", "/api/tasks", {
  id: task.id,
  action: "toggle",
  areaId: task.areas[2].id,
  done: true,
  photo: PHOTO,
});
toggleData = await toggleRes.json().catch(() => ({}));
step(
  "Bereich 3 abgehakt + Foto — Aufgabe erledigt",
  toggleRes.status === 200 &&
    progressOf(toggleData.task) === "3/3" &&
    Boolean(toggleData.task.completedAt) &&
    Boolean(toggleData.task.areas[2].photoUrl),
);
const audit2Res = await call(adm, "GET", "/api/admin/audit");
const audit2Data = await audit2Res.json().catch(() => ({}));
step(
  "Audit-Log führt Firma, Beitritt + Aufgabe",
  audit2Res.status === 200 &&
    (audit2Data.entries || []).some((e) => e.action === "company.create") &&
    (audit2Data.entries || []).some((e) => e.action === "company.join") &&
    (audit2Data.entries || []).some((e) => e.action === "task.create" && e.targetEmail === EMP.email),
);

/* 12) System-Status (Diagnose) */
const sysRes = await call(adm, "GET", "/api/admin/system");
const sysData = await sysRes.json().catch(() => ({}));
step(
  "System-Status ehrlich",
  sysRes.status === 200 &&
    ["memory", "blob", "file", "postgres"].includes(sysData.dataBackend) &&
    typeof sysData.dataDurable === "boolean" &&
    typeof sysData.appUrlSet === "boolean" &&
    typeof sysData.festagConfigured === "boolean" &&
    typeof sysData.mailConfigured === "boolean" &&
    typeof sysData.oauth?.google === "boolean" &&
    typeof sysData.oauth?.apple === "boolean",
  `Backend: ${sysData.dataBackend}, dauerhaft: ${sysData.dataDurable}`,
);

/* 13) Arbeitgeber-Start: Übersicht liefert Kennzahlen + offene Aufgaben */
const openTaskRes = await call(adm, "POST", "/api/tasks", {
  title: "Lager sortieren",
  forEmail: EMP.email,
  date: day(today),
  areas: [{ label: "Regale" }, { label: "Kisten" }],
});
step("Zweite Aufgabe (offen) erstellt", openTaskRes.status === 201);
const overview2Res = await call(adm, "GET", "/api/admin/overview");
const overview2Data = await overview2Res.json().catch(() => ({}));
const annaOverview = (overview2Data.members || []).find((m) => m.email === EMP.email);
step(
  "Arbeitgeber-Start: Kennzahlen + offene Aufgaben",
  overview2Res.status === 200 &&
    overview2Data.summary?.total >= 2 &&
    typeof overview2Data.summary?.present === "number" &&
    overview2Data.summary?.openTasks >= 1 &&
    (annaOverview?.openTasks || []).some((t) => t.title === "Lager sortieren" && t.done === 0 && t.total === 2),
  `Offen gesamt: ${overview2Data.summary?.openTasks}`,
);

/* 14) Team-Kalender: Bereich + Arbeitstage setzen */
const monday = new Date(today);
monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
const sunday = new Date(monday);
sunday.setDate(monday.getDate() + 6);
const calRes = await call(adm, "GET", `/api/admin/calendar?from=${day(monday)}&to=${day(sunday)}`);
const calData = await calRes.json().catch(() => ({}));
const annaCal = (calData.members || []).find((m) => m.email === EMP.email);
step(
  "Team-Kalender zeigt Einsätze + Schichten der Woche",
  calRes.status === 200 &&
    JSON.stringify(calData.workdays) === JSON.stringify([0, 1, 2, 3, 4]) &&
    (annaCal?.entries || []).some((e) => e.date === day(today)) &&
    (annaCal?.shifts || []).some((s) => s.date === day(today) && s.status === "done"),
);
const calDenied = await call(emp, "GET", `/api/admin/calendar?from=${day(monday)}&to=${day(sunday)}`);
step("Team-Kalender für Mitarbeiter gesperrt", calDenied.status === 403);
const workdaysRes = await call(adm, "POST", "/api/admin/calendar", { workdays: [0, 1, 2, 3, 4, 5] });
const workdaysData = await workdaysRes.json().catch(() => ({}));
step(
  "Arbeitstage setzen (Mo–Sa)",
  workdaysRes.status === 200 && JSON.stringify(workdaysData.workdays) === JSON.stringify([0, 1, 2, 3, 4, 5]),
);
const cal2Res = await call(adm, "GET", `/api/admin/calendar?from=${day(monday)}&to=${day(sunday)}`);
const cal2Data = await cal2Res.json().catch(() => ({}));
step("Arbeitstage bleiben gespeichert", JSON.stringify(cal2Data.workdays) === JSON.stringify([0, 1, 2, 3, 4, 5]));

/* 15) Composer-Pfade: Schicht ändern + streichen (Assign-API) */
const calTodayRes = await call(adm, "GET", `/api/admin/calendar?from=${day(today)}&to=${day(today)}`);
const calTodayData = await calTodayRes.json().catch(() => ({}));
const annaToday = (calTodayData.members || []).find((m) => m.email === EMP.email);
const entryToChange = (annaToday?.entries || [])[0];
step("Zu ändernder Einsatz im Kalender gefunden", Boolean(entryToChange?.id));
const updateRes = await call(adm, "POST", "/api/admin/assign", {
  kind: "schedule.update",
  forEmail: EMP.email,
  entryId: entryToChange?.id,
  startTime: "09:00",
  endTime: "17:00",
});
const updateData = await updateRes.json().catch(() => ({}));
step(
  "Schicht ändern (Composer-Pfad)",
  updateRes.status === 200 && updateData.entry?.startTime === "09:00" && updateData.entry?.endTime === "17:00",
);
const deleteRes = await call(adm, "POST", "/api/admin/assign", {
  kind: "schedule.delete",
  forEmail: EMP.email,
  entryId: entryToChange?.id,
});
step("Schicht streichen (Composer-Pfad)", deleteRes.status === 200);
const calToday2Res = await call(adm, "GET", `/api/admin/calendar?from=${day(today)}&to=${day(today)}`);
const calToday2Data = await calToday2Res.json().catch(() => ({}));
const annaToday2 = (calToday2Data.members || []).find((m) => m.email === EMP.email);
step(
  "Gestrichener Einsatz ist weg",
  !(annaToday2?.entries || []).some((e) => e.id === entryToChange?.id),
);
const audit3Res = await call(adm, "GET", "/api/admin/audit");
const audit3Data = await audit3Res.json().catch(() => ({}));
step(
  "Audit-Log führt Änderung, Streichung + Arbeitstage",
  audit3Res.status === 200 &&
    (audit3Data.entries || []).some((e) => e.action === "schedule.update") &&
    (audit3Data.entries || []).some((e) => e.action === "schedule.delete") &&
    (audit3Data.entries || []).some((e) => e.action === "company.workdays"),
);

/* 16) Einladung per Composer-Pfad: ohne Mail-Schlüssel ehrlich „ausstehend" */
const inviteRes = await call(adm, "POST", "/api/company", { action: "invite", email: "neu@test.local" });
const inviteData = await inviteRes.json().catch(() => ({}));
step(
  "Einladung ohne Mail-Schlüssel ehrlich ausstehend",
  inviteRes.status === 200 && inviteData.mailSent === false && Boolean(inviteData.inviteCode),
);

/* 17) Session-Bericht: PDF aus der Story + ehrlicher Versand-Status */
async function pdfTextOf(buf) {
  const { inflateSync } = await import("zlib");
  const raw = buf.toString("latin1");
  const chunks = [raw];
  let idx = 0;
  while (true) {
    const s = raw.indexOf("stream", idx);
    if (s < 0) break;
    const startAt = s + 6 + (raw[s + 6] === "\r" ? 2 : 1);
    const end = raw.indexOf("endstream", startAt);
    if (end < 0) break;
    try {
      chunks.push(inflateSync(buf.subarray(startAt, end)).toString("latin1"));
    } catch { /* unkomprimierter Stream */ }
    idx = end + 9;
  }
  return [...chunks.join("\n").matchAll(/<([0-9a-fA-F]+)>\s*Tj/g)]
    .map((m) => Buffer.from(m[1], "hex").toString("latin1"))
    .join(" ");
}
const reportRes = await fetch(`${BASE}/api/shifts/report?id=${shiftId}`, { headers: { Cookie: emp } });
const reportBuf = Buffer.from(await reportRes.arrayBuffer());
const reportText = reportRes.status === 200 ? await pdfTextOf(reportBuf) : "";
step(
  "Session-Bericht (PDF) aus der Story",
  reportRes.status === 200 &&
    reportBuf.subarray(0, 5).toString() === "%PDF-" &&
    reportText.includes("Session-Bericht") &&
    reportText.includes("Unterwegs festgehalten") &&
    reportText.includes("Spiegel"),
);
const reportSendRes = await call(emp, "POST", "/api/shifts/report", { id: shiftId, to: "kunde@test.local" });
const reportSendData = await reportSendRes.json().catch(() => ({}));
step(
  "Bericht-Versand ohne Mail-Schlüssel ehrlich ausstehend",
  reportSendRes.status === 503 && reportSendData.pending === true,
  `Status ${reportSendRes.status} (mit RESEND_API_KEY würde er senden)`,
);
const reportForeignRes = await fetch(`${BASE}/api/shifts/report?id=${shiftId}`, { headers: { Cookie: adm } });
step("Bericht fremder Schichten nicht abrufbar", reportForeignRes.status === 404);

/* 18) PlanD-Lücken: Verfügbarkeit hinterlegen + Admin sieht sie, Mitarbeiter nicht fremde */
const availRes = await call(emp, "PUT", "/api/availability", {
  weekly: { 0: { from: "07:00", to: "15:00" }, 6: "off" },
});
const availData = await availRes.json().catch(() => ({}));
step(
  "Verfügbarkeit gespeichert",
  availRes.status === 200 && availData.availability?.weekly?.[0]?.[0]?.from === "07:00" && availData.availability?.weekly?.[6] === "off",
);
const availAdmRes = await call(adm, "GET", `/api/availability?email=${encodeURIComponent(EMP.email)}`);
const availAdmData = await availAdmRes.json().catch(() => ({}));
step("Admin liest Mitarbeiter-Verfügbarkeit", availAdmRes.status === 200 && availAdmData.availability?.weekly?.[0]?.[0]?.to === "15:00");
const availDenied = await call(emp, "GET", `/api/availability?email=${encodeURIComponent(ADM.email)}`);
step("Fremde Verfügbarkeit für Mitarbeiter gesperrt", availDenied.status === 403);

/* 19) Abwesenheit: Antrag (Urlaub Mo–Mi nächste Woche) → Konto offen → Admin genehmigt → Konto gebucht */
const dow = (today.getDay() + 6) % 7; // 0 = Montag
const untilMonday = (7 - dow) % 7 || 7;
const absFromD = new Date(today);
absFromD.setDate(today.getDate() + untilMonday);
const absToD = new Date(absFromD);
absToD.setDate(absFromD.getDate() + 2);
const absFrom = day(absFromD);
const absTo = day(absToD);
const absRes = await call(emp, "POST", "/api/absences", { kind: "urlaub", from: absFrom, to: absTo, note: "Familienurlaub" });
const absData = await absRes.json().catch(() => ({}));
step("Urlaubsantrag gestellt", absRes.status === 201 && absData.absence?.status === "beantragt");
const absenceId = absData.absence?.id;
// Der Urlaub liegt „nächste Woche", Ende Dezember also schon im neuen Jahr. Das Konto zeigt das laufende Jahr, die
// Vorschau rechnet mit dem Jahr des Zeitraums. Feiertage kosten nichts. Ohne Festlegung gilt der gesetzliche
// Mindesturlaub: 4 Wochen mal 6 Arbeitstage = 24 (Stefan, 26.12.2026).
const vorschau = async (von, bis) => (await (await call(emp, "GET", `/api/absences?kind=urlaub&from=${von}&to=${bis}`)).json().catch(() => ({}))).preview || {};
let imKonto = 0; // Urlaubstage, die im laufenden Jahr zählen
for (let i = 0; i < 3; i++) {
  const d = new Date(absFromD);
  d.setDate(absFromD.getDate() + i);
  if (d.getFullYear() === today.getFullYear() && (await vorschau(day(d), day(d))).holidays?.length === 0) imKonto += 1;
}
const kontoOpenRes = await call(emp, "GET", "/api/absences");
const kontoOpen = await kontoOpenRes.json().catch(() => ({}));
step(
  "Urlaubskonto zeigt die offenen Tage des laufenden Jahres",
  kontoOpenRes.status === 200 && kontoOpen.vacation?.pendingDays === imKonto && kontoOpen.vacation?.entitlement === 24,
  `offen=${kontoOpen.vacation?.pendingDays} erwartet=${imKonto} Anspruch=${kontoOpen.vacation?.entitlement}`,
);
const decideRes = await call(adm, "PATCH", "/api/absences", { action: "decide", id: absenceId, decision: "genehmigt" });
step("Admin genehmigt den Urlaub", decideRes.status === 200);
const kontoRes = await call(emp, "GET", "/api/absences");
const konto = await kontoRes.json().catch(() => ({}));
step(
  "Urlaubskonto gebucht (genehmigte Tage gehen von 24 ab)",
  konto.vacation?.approvedDays === imKonto && konto.vacation?.remaining === 24 - imKonto,
  `genehmigt=${konto.vacation?.approvedDays} übrig=${konto.vacation?.remaining}`,
);
const empDecideDenied = await call(emp, "PATCH", "/api/absences", { action: "decide", id: absenceId, decision: "abgelehnt" });
step("Mitarbeiter darf Anträge nicht entscheiden", empDecideDenied.status === 403);

/* 20) Konflikt-Warnung: Zuweisung in genehmigte Abwesenheit warnt; freie Schicht für den Tausch */
const conflictRes = await call(adm, "POST", "/api/admin/assign", {
  kind: "schedule",
  forEmail: EMP.email,
  dates: [absFrom],
  startTime: "08:00",
  endTime: "16:00",
  title: "Kollidiert mit Urlaub",
});
const conflictData = await conflictRes.json().catch(() => ({}));
step(
  "Zuweisung trotz Abwesenheit möglich — aber mit Warnung",
  conflictRes.status === 201 && (conflictData.warnings || []).some((w) => w.includes("abwesend")),
  (conflictData.warnings || [])[0] || "keine Warnung",
);
// Verfügbarkeit aus 18): montags 07:00 bis 15:00, sonntags nie. Dazu eine Ausnahme für einen einzelnen Dienstag.
const inTagen = (n) => { const d = new Date(absFromD); d.setDate(absFromD.getDate() + n); return day(d); };
const warnungen = async (date, startTime, endTime) => {
  const res = await call(adm, "POST", "/api/admin/assign", { kind: "schedule", forEmail: EMP.email, dates: [date], startTime, endTime, title: "Verfügbarkeits-Probe" });
  return res.status === 201 ? ((await res.json().catch(() => ({}))).warnings || []).join(" ") : `Status ${res.status}`;
};
await call(emp, "POST", "/api/availability", { date: inTagen(8), kind: "off" });
const wSonntag = await warnungen(inTagen(13), "08:00", "12:00");
const wSpaet = await warnungen(inTagen(7), "14:00", "18:00");
const wAusnahme = await warnungen(inTagen(8), "08:00", "12:00");
const wPasst = await warnungen(inTagen(7), "08:00", "12:00");
step("Zuweisung warnt am nicht verfügbaren Wochentag", wSonntag.includes("nicht verfügbar"), wSonntag);
step("Warnung nennt das Datum auf Deutsch", / am \d{1,2}\. [A-ZÄ][a-zä]+ als /.test(wSonntag), wSonntag);
step("Zuweisung warnt außerhalb der verfügbaren Zeit", wSpaet.includes("nur 07:00–15:00"), wSpaet);
step("Zuweisung warnt bei einer Ausnahme für einen einzelnen Tag", wAusnahme.includes("nicht verfügbar"), wAusnahme);
step("Zuweisung in der verfügbaren Zeit bleibt ohne Warnung", wPasst === "", wPasst);
// Die Proben wieder entfernen, damit die folgenden Schritte einen leeren Plan vorfinden.
for (const e of ((await (await call(emp, "GET", "/api/schedule")).json().catch(() => ({}))).entries || []).filter((x) => x.title === "Verfügbarkeits-Probe")) {
  await call(adm, "POST", "/api/admin/assign", { kind: "schedule.delete", forEmail: EMP.email, entryId: e.id });
}
const swapDateD = new Date(absFromD);
swapDateD.setDate(absFromD.getDate() + 11); // Freitag der Folgewoche
const swapDate = day(swapDateD);
const swapAssignRes = await call(adm, "POST", "/api/admin/assign", {
  kind: "schedule",
  forEmail: EMP.email,
  dates: [swapDate],
  startTime: "09:00",
  endTime: "17:00",
  title: "Tausch-Schicht",
});
step("Schicht für die Tausch-Börse zugewiesen", swapAssignRes.status === 201);

/* 21) Schicht-Vorlage anlegen, auf 2 Dienstage anwenden, löschen */
const tplRes = await call(adm, "POST", "/api/admin/templates", {
  title: "E2E Vorlage Frühschicht",
  startTime: "06:00",
  endTime: "14:00",
  weekdays: [1],
});
const tplData = await tplRes.json().catch(() => ({}));
step("Schicht-Vorlage angelegt", tplRes.status === 201 && tplData.template?.id);
const tue1D = new Date(absFromD);
tue1D.setDate(absFromD.getDate() + 22); // Dienstag in 3 Wochen
const tue2D = new Date(tue1D);
tue2D.setDate(tue1D.getDate() + 7);
const applyRes = await call(adm, "PATCH", "/api/admin/templates", {
  action: "apply",
  templateId: tplData.template?.id,
  forEmail: EMP.email,
  from: day(tue1D),
  to: day(tue2D),
});
const applyData = await applyRes.json().catch(() => ({}));
step("Vorlage erzeugt genau 2 Einsätze (2 Dienstage)", applyRes.status === 201 && applyData.created === 2, `created=${applyData.created}`);
const tplDelRes = await call(adm, "PATCH", "/api/admin/templates", { action: "delete", templateId: tplData.template?.id });
step("Vorlage gelöscht", tplDelRes.status === 200);

/* 22) Tausch-Börse: anbieten → Admin will übernehmen → Admin gibt frei → Einsatz wechselt Besitzer */
const empSchedRes = await call(emp, "GET", "/api/schedule");
const empSched = await empSchedRes.json().catch(() => ({}));
const swapEntry = (empSched.entries || []).find((e) => e.title === "Tausch-Schicht");
step("Tausch-Schicht liegt bei der Mitarbeiterin", Boolean(swapEntry?.id));
const offerRes = await call(emp, "POST", "/api/swaps", { action: "offer", entryId: swapEntry?.id });
const offerData = await offerRes.json().catch(() => ({}));
step("Einsatz in der Börse angeboten", offerRes.status === 200 && Boolean(offerData.entry?.swapOffer));
const boardRes = await call(adm, "GET", "/api/swaps");
const board = await boardRes.json().catch(() => ({}));
step("Admin sieht das Angebot", (board.offers || []).some((o) => o.id === swapEntry?.id));
const acceptRes = await call(adm, "POST", "/api/swaps", { action: "accept", entryId: swapEntry?.id, ownerEmail: EMP.email });
const acceptData = await acceptRes.json().catch(() => ({}));
step("Übernahme angefragt", acceptRes.status === 201 && acceptData.swap?.status === "offen");
const empSwapDecide = await call(emp, "POST", "/api/swaps", { action: "decide", requestId: acceptData.swap?.id, decision: "genehmigt" });
step("Mitarbeiter darf Tausche nicht freigeben", empSwapDecide.status === 403);
const swapDecideRes = await call(adm, "POST", "/api/swaps", { action: "decide", requestId: acceptData.swap?.id, decision: "genehmigt" });
step("Admin gibt den Tausch frei", swapDecideRes.status === 200);
const admSchedRes = await call(adm, "GET", "/api/schedule");
const admSched = await admSchedRes.json().catch(() => ({}));
const empSched2Res = await call(emp, "GET", "/api/schedule");
const empSched2 = await empSched2Res.json().catch(() => ({}));
step(
  "Einsatz ist zum Admin gewechselt",
  (admSched.entries || []).some((e) => e.id === swapEntry?.id) && !(empSched2.entries || []).some((e) => e.id === swapEntry?.id),
);

/* 23) Vertretung: Einsatz per Reassign übertragen */
const coverDateD = new Date(absFromD);
coverDateD.setDate(absFromD.getDate() + 18);
const coverAssignRes = await call(adm, "POST", "/api/admin/assign", {
  kind: "schedule",
  forEmail: EMP.email,
  dates: [day(coverDateD)],
  startTime: "10:00",
  endTime: "18:00",
  title: "Vertretungs-Schicht",
});
step("Vertretungs-Schicht zugewiesen", coverAssignRes.status === 201);
const empSched3Res = await call(emp, "GET", "/api/schedule");
const empSched3 = await empSched3Res.json().catch(() => ({}));
const coverEntry = (empSched3.entries || []).find((e) => e.title === "Vertretungs-Schicht");
const reassignRes = await call(adm, "POST", "/api/admin/reassign", {
  entryId: coverEntry?.id,
  fromEmail: EMP.email,
  toEmail: ADM.email,
});
step("Vertretung übertragen", reassignRes.status === 200);
const admSched2Res = await call(adm, "GET", "/api/schedule");
const admSched2 = await admSched2Res.json().catch(() => ({}));
step("Übertragener Einsatz liegt beim Admin", (admSched2.entries || []).some((e) => e.id === coverEntry?.id));

/* 24) Urlaubsanspruch setzen + Antrag zurückziehen */
const setDaysRes = await call(adm, "PATCH", "/api/absences", { action: "vacationDays", email: EMP.email, days: 25 });
step("Admin setzt Urlaubsanspruch auf 25", setDaysRes.status === 200);
const konto2Res = await call(emp, "GET", "/api/absences");
const konto2 = await konto2Res.json().catch(() => ({}));
step("Urlaubskonto rechnet mit 25", konto2.vacation?.entitlement === 25 && konto2.vacation?.remaining === 25 - imKonto);
// Urlaub im nächsten Jahr geht vom Anspruch des nächsten Jahres ab, nicht vom Rest des laufenden.
const naechstes = today.getFullYear() + 1;
const imNeuen = 3 - imKonto - ((await vorschau(absFrom, absTo)).holidays?.length || 0);
const vorNeu = await vorschau(`${naechstes}-07-05`, `${naechstes}-07-05`);
step(
  "Urlaub im nächsten Jahr rechnet mit dem Konto des nächsten Jahres",
  vorNeu.left === 25 - vorNeu.days - (absTo.startsWith(String(naechstes)) ? imNeuen : 0),
  `bleibt=${vorNeu.left} kostet=${vorNeu.days}`,
);
const sickRes = await call(emp, "POST", "/api/absences", { kind: "krank", from: swapDate, to: swapDate });
const sickData = await sickRes.json().catch(() => ({}));
const cancelRes = await call(emp, "PATCH", "/api/absences", { action: "cancel", id: sickData.absence?.id });
step("Offener Antrag lässt sich zurückziehen", cancelRes.status === 200);
const konto3Res = await call(emp, "GET", "/api/absences");
const konto3 = await konto3Res.json().catch(() => ({}));
step("Zurückgezogener Antrag ist weg", !(konto3.absences || []).some((a) => a.id === sickData.absence?.id));

/* 25) Auswertung + Lohn-Vorbereitung (nur Admin) */
const month = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
const reportTeamRes = await call(adm, "GET", `/api/admin/report?month=${month}`);
const reportTeam = await reportTeamRes.json().catch(() => ({}));
const empRow = (reportTeam.rows || []).find((r) => r.email === EMP.email);
step(
  "Team-Auswertung mit Mitarbeiterin + Planzahlen",
  reportTeamRes.status === 200 && Boolean(empRow) && empRow.plannedMinutes > 0,
  `Soll=${empRow?.plannedMinutes} Min.`,
);
const reportDenied = await call(emp, "GET", `/api/admin/report?month=${month}`);
step("Auswertung für Mitarbeiter gesperrt", reportDenied.status === 403);
const payrollRes = await fetch(`${BASE}/api/admin/payroll?month=${month}`, { headers: { Cookie: adm } });
const payrollText = await payrollRes.text();
step(
  "Lohn-Vorbereitung als CSV mit Mitarbeiterin",
  payrollRes.status === 200 && payrollText.includes("Mitarbeiter") && payrollText.includes(EMP.email),
);

/* 26) Benachrichtigungs-Center: Ereignisse der vorigen Schritte sind angekommen */
const notifEmpRes = await call(emp, "GET", "/api/notifications");
const notifEmp = await notifEmpRes.json().catch(() => ({}));
const empKinds = (notifEmp.notifications || []).map((n) => n.kind);
step(
  "Mitarbeiterin hat Benachrichtigungen (Zuweisung + Entscheidung + Tausch)",
  notifEmpRes.status === 200 &&
    empKinds.includes("assignment") &&
    empKinds.includes("absence.decision") &&
    empKinds.includes("swap.request") &&
    empKinds.includes("swap.decision") &&
    notifEmp.unread > 0,
  `${(notifEmp.notifications || []).length} Einträge, ${notifEmp.unread} ungelesen`,
);
step(
  "Kanal-Status ehrlich: Push nicht eingerichtet",
  notifEmp.pushConfigured === false && typeof notifEmp.mailConfigured === "boolean",
  `Mail konfiguriert: ${notifEmp.mailConfigured}`,
);
const notifAdmRes = await call(adm, "GET", "/api/notifications");
const notifAdm = await notifAdmRes.json().catch(() => ({}));
const admKinds = (notifAdm.notifications || []).map((n) => n.kind);
step(
  "Admin hat Benachrichtigungen (Abwesenheits-Antrag + Beitritt)",
  notifAdmRes.status === 200 && admKinds.includes("absence.request") && admKinds.includes("invite"),
  `Arten: ${[...new Set(admKinds)].join(", ")}`,
);
const firstUnread = (notifEmp.notifications || []).find((n) => !n.readAt);
const readOneRes = await call(emp, "PATCH", "/api/notifications", { action: "read", id: firstUnread?.id });
const readOne = await readOneRes.json().catch(() => ({}));
step("Einzelne Benachrichtigung als gelesen markieren", readOneRes.status === 200 && readOne.unread === notifEmp.unread - 1);
const readAllRes = await call(emp, "PATCH", "/api/notifications", { action: "readAll" });
const notifEmp2Res = await call(emp, "GET", "/api/notifications");
const notifEmp2 = await notifEmp2Res.json().catch(() => ({}));
step("Alle gelesen → Zähler auf 0", readAllRes.status === 200 && notifEmp2.unread === 0);

/* 27) Einsatzort mit Radius: Start weit außerhalb → Markierung + Admin-Hinweis */
const siteRes = await call(adm, "POST", "/api/company", {
  action: "site.add",
  name: "Fitnessstudio",
  lat: 48.137,
  lng: 11.575,
  radiusM: 200,
});
const siteData = await siteRes.json().catch(() => ({}));
step(
  "Admin legt Einsatzort mit Radius 200 m an",
  siteRes.status === 201 && (siteData.sites || []).some((s) => s.name === "Fitnessstudio" && s.radiusM === 200),
);
const farRes = await call(emp, "POST", "/api/shifts", {
  label: "Fitnessstudio",
  geo: { lat: 48.35, lng: 11.85, accuracy: 15 },
});
const farData = await farRes.json().catch(() => ({}));
step(
  "Start weit außerhalb → Schicht markiert (kein Blocken)",
  farRes.status === 201 &&
    farData.shift?.geoFlag?.siteName === "Fitnessstudio" &&
    farData.shift?.geoFlag?.at === "start" &&
    farData.shift?.geoFlag?.distanceM > 200,
  farData.shift?.geoFlag ? `${farData.shift.geoFlag.distanceM} m entfernt` : "keine Markierung",
);
const notifAdm2Res = await call(adm, "GET", "/api/notifications");
const notifAdm2 = await notifAdm2Res.json().catch(() => ({}));
step(
  "Admin wird über den Standort-Start benachrichtigt",
  (notifAdm2.notifications || []).some((n) => n.kind === "geo.flag"),
);
await call(emp, "PATCH", "/api/shifts", { id: farData.shift?.id, action: "stop", geo: { lat: 48.35, lng: 11.85, accuracy: 15 } });
const nearRes = await call(emp, "POST", "/api/shifts", {
  label: "Fitnessstudio",
  geo: { lat: 48.137, lng: 11.575, accuracy: 10 },
});
const nearData = await nearRes.json().catch(() => ({}));
step("Start am Einsatzort → keine Markierung", nearRes.status === 201 && !nearData.shift?.geoFlag);
await call(emp, "PATCH", "/api/shifts", { id: nearData.shift?.id, action: "stop", geo: { lat: 48.137, lng: 11.575, accuracy: 10 } });
const overviewGeoRes = await call(adm, "GET", "/api/admin/overview");
const overviewGeo = await overviewGeoRes.json().catch(() => ({}));
const empMember2 = (overviewGeo.members || []).find((m) => m.email === EMP.email);
step(
  "Admin-Übersicht zeigt die Standort-Markierung von heute",
  (empMember2?.todayShifts || []).some((s) => s.geoFlag?.siteName === "Fitnessstudio"),
);

/* 28) Fahrzeit: Start/Stopp in der Schicht + nachträglich, getrennt ausgewiesen */
const driveStartRes = await call(emp, "POST", "/api/shifts", { label: "Fahrzeit-Test" });
const driveShift = (await driveStartRes.json().catch(() => ({}))).shift;
const dStartRes = await call(emp, "PATCH", "/api/shifts", { id: driveShift?.id, action: "driveStart" });
const dStart = await dStartRes.json().catch(() => ({}));
step("Fahrzeit starten", dStartRes.status === 200 && (dStart.shift?.drives || []).some((d) => !d.endAt));
const dStart2Res = await call(emp, "PATCH", "/api/shifts", { id: driveShift?.id, action: "driveStart" });
step("Zweite Fahrzeit parallel wird abgelehnt", dStart2Res.status === 400);
const dStopRes = await call(emp, "PATCH", "/api/shifts", { id: driveShift?.id, action: "driveStop" });
const dStop = await dStopRes.json().catch(() => ({}));
step("Fahrzeit stoppen", dStopRes.status === 200 && (dStop.shift?.drives || []).every((d) => d.endAt));
const retroRes = await call(emp, "PATCH", "/api/shifts", {
  id: driveShift?.id,
  action: "addDrive",
  // Nach der ersten Fahrzeit: dieselbe Zeit zweimal lehnt der Server ab.
  startAt: (dStop.shift?.drives || [])[0]?.endAt,
  endAt: new Date().toISOString(),
});
const retro = await retroRes.json().catch(() => ({}));
step("Fahrzeit nachträglich eintragen", retroRes.status === 200 && (retro.shift?.drives || []).length === 2);
const retroBadRes = await call(emp, "PATCH", "/api/shifts", {
  id: driveShift?.id,
  action: "addDrive",
  startAt: new Date(Date.now() + 3600_000).toISOString(),
  endAt: new Date(Date.now() + 7200_000).toISOString(),
});
step("Fahrzeit außerhalb der Schicht wird abgelehnt", retroBadRes.status === 400);
await call(emp, "PATCH", "/api/shifts", { id: driveShift?.id, action: "stop" });
const payroll2Res = await fetch(`${BASE}/api/admin/payroll?month=${month}`, { headers: { Cookie: adm } });
const payroll2Text = await payroll2Res.text();
step("Lohn-Vorbereitung weist Fahrzeit getrennt aus", payroll2Res.status === 200 && payroll2Text.includes("Fahrzeit-Stunden"));
const exportCsvRes = await fetch(`${BASE}/api/export?format=csv`, { headers: { Cookie: emp } });
const exportCsvText = await exportCsvRes.text();
step("Zeiten-Export (CSV) hat eine Fahrzeit-Spalte", exportCsvRes.status === 200 && exportCsvText.includes("Fahrzeit"));
const report2Res = await call(adm, "GET", `/api/admin/report?month=${month}`);
const report2 = await report2Res.json().catch(() => ({}));
const empRow2 = (report2.rows || []).find((r) => r.email === EMP.email);
step("Team-Auswertung führt Fahrzeit-Minuten", typeof empRow2?.driveMinutes === "number");

/* 29) Kundenunterschrift auf dem Session-Bericht (PDF) */
const signBadRes = await call(emp, "PATCH", "/api/shifts", { id: shiftId, action: "sign", name: "", image: PHOTO });
step("Unterschrift ohne Namen wird abgelehnt", signBadRes.status === 400);
const signRes = await call(emp, "PATCH", "/api/shifts", { id: shiftId, action: "sign", name: "Kunde Test", image: PHOTO });
const signData = await signRes.json().catch(() => ({}));
step(
  "Kundenunterschrift speichern (Canvas-Bild + Klarschrift)",
  signRes.status === 200 && signData.shift?.signature?.name === "Kunde Test" && Boolean(signData.shift?.signature?.imageUrl),
);
const reportPdfRes = await fetch(`${BASE}/api/shifts/report?id=${shiftId}`, { headers: { Cookie: emp } });
const reportPdfBuf = Buffer.from(await reportPdfRes.arrayBuffer());
let reportPdfText = "";
{
  const { inflateSync } = await import("zlib");
  const raw = reportPdfBuf.toString("latin1");
  const chunks = [raw];
  let idx = 0;
  while (true) {
    const s = raw.indexOf("stream", idx);
    if (s < 0) break;
    const startAt = s + 6 + (raw[s + 6] === "\r" ? 2 : 1);
    const end = raw.indexOf("endstream", startAt);
    if (end < 0) break;
    try {
      chunks.push(inflateSync(reportPdfBuf.subarray(startAt, end)).toString("latin1"));
    } catch { /* unkomprimierter Stream */ }
    idx = end + 9;
  }
  const joined = chunks.join("\n");
  reportPdfText = [...joined.matchAll(/<([0-9a-fA-F]+)>\s*Tj/g)]
    .map((m) => Buffer.from(m[1], "hex").toString("latin1"))
    .join(" ");
}
step(
  "Session-Bericht (PDF) enthält die Unterschrift",
  reportPdfRes.status === 200 && reportPdfText.includes("Unterschrieben") && reportPdfText.includes("Kunde Test"),
);

/* 30) Rundgang-Bericht → Admin wird benachrichtigt */
const walkRes = await call(emp, "POST", "/api/walkthroughs", { title: "Objekt E2E" });
const walkData = await walkRes.json().catch(() => ({}));
const walkFinishRes = await call(emp, "PATCH", "/api/walkthroughs", { id: walkData.walk?.id, action: "finish" });
step("Rundgang abschließen", walkFinishRes.status === 200);
const notifAdm3Res = await call(adm, "GET", "/api/notifications");
const notifAdm3 = await notifAdm3Res.json().catch(() => ({}));
step(
  "Admin wird über den neuen Bericht benachrichtigt",
  (notifAdm3.notifications || []).some((n) => n.kind === "report"),
);

/* 31) Einsatzort wieder entfernen (Aufräumen + Rückweg) */
const siteDelRes = await call(adm, "POST", "/api/company", {
  action: "site.remove",
  siteId: (siteData.sites || []).find((s) => s.name === "Fitnessstudio")?.id,
});
const siteDel = await siteDelRes.json().catch(() => ({}));
step("Einsatzort entfernen", siteDelRes.status === 200 && !(siteDel.sites || []).some((s) => s.name === "Fitnessstudio"));

/* 32) Stufe 3: Offline-Start (Phase H), Zeit-Freigaben (9.4), Automationen (9.5) */
// Sicherheitshalber: keine laufende Schicht der Mitarbeiterin offen lassen.
const preShiftsRes = await call(emp, "GET", "/api/shifts");
const preShifts = await preShiftsRes.json().catch(() => ({}));
for (const s of preShifts.shifts || []) {
  if (s.status === "running" || s.status === "paused") {
    await call(emp, "PATCH", "/api/shifts", { id: s.id, action: "stop" });
  }
}
// Der Server schiebt einen Start nie vor das Ende der letzten Schicht derselben Person (keine Überschneidung):
// Die Offline-Prüfung läuft deshalb mit einer frischen Person ohne frühere Schichten.
const regOff = await register({ name: "E2E Offline", email: `e2e-off-${stamp}@test.local` });
const offCookie = regOff.cookie;
// Offline erfasster Start: Geräte-Zeit 3 Std. zurück wird übernommen + markiert.
const offlineStart = new Date(Date.now() - 3 * 3600_000).toISOString();
const offStartRes = await call(offCookie, "POST", "/api/shifts", { label: "Offline-Test", clientAt: offlineStart, offlineCapture: true });
const offStart = await offStartRes.json().catch(() => ({}));
if (process.env.DBG) console.log("DBG off", offStartRes.status, JSON.stringify(offStart).slice(0,300));
step(
  "Offline-Start übernimmt die Geräte-Zeit und markiert die Schicht",
  offStartRes.status === 201 &&
    offStart.shift?.offline === true &&
    Math.abs(new Date(offStart.shift?.startAt || 0).getTime() - new Date(offlineStart).getTime()) < 5000,
);
const offlineEnd = new Date(Date.now() - 2 * 3600_000).toISOString();
const offStopRes = await call(offCookie, "PATCH", "/api/shifts", {
  id: offStart.shift?.id,
  action: "stop",
  clientAt: offlineEnd, offlineCapture: true,
});
const offStop = await offStopRes.json().catch(() => ({}));
step(
  "Offline-Stopp übernimmt die Geräte-Zeit",
  offStopRes.status === 200 &&
    offStop.shift?.status === "done" &&
    Math.abs(new Date(offStop.shift?.endAt || 0).getTime() - new Date(offlineEnd).getTime()) < 5000,
);
// Unplausible Geräte-Zeit (Zukunft) wird nicht übernommen.
const futureRes = await call(offCookie, "POST", "/api/shifts", {
  label: "Zukunfts-Test",
  offlineCapture: true,
  clientAt: new Date(Date.now() + 3600_000).toISOString(),
});
const futureData = await futureRes.json().catch(() => ({}));
step(
  "Geräte-Zeit in der Zukunft wird ehrlich verworfen",
  futureRes.status === 201 && !futureData.shift?.offline,
);
if (futureData.shift?.id) {
  await call(offCookie, "PATCH", "/api/shifts", { id: futureData.shift.id, action: "stop" });
}

// Zeit-Freigaben: Admin sieht die abgeschlossene Schicht der Mitarbeiterin offen.
const timesRes = await call(adm, "GET", "/api/admin/times");
const timesData = await timesRes.json().catch(() => ({}));
const timeRow = (timesData.times || []).find((t) => t.id === stopData.shift?.id);
step("Admin sieht die Zeiten der Firma mit Freigabe-Stand", timesRes.status === 200 && Boolean(timeRow) && !timeRow.approval);
const timesDenied = await call(emp, "GET", "/api/admin/times");
step("Zeiten-Liste für Mitarbeiter gesperrt", timesDenied.status === 403);
const decideDenied = await call(emp, "PATCH", "/api/admin/times", { decision: "freigegeben", ids: [stopData.shift?.id] });
step("Mitarbeiter darf keine Zeiten freigeben", decideDenied.status === 403);
const backNoComment = await call(adm, "PATCH", "/api/admin/times", { decision: "zurueck", ids: [stopData.shift?.id] });
step("Zurückschicken ohne Kommentar wird abgelehnt", backNoComment.status === 400);
const backRes = await call(adm, "PATCH", "/api/admin/times", {
  decision: "zurueck",
  ids: [stopData.shift?.id],
  comment: "Startzeit bitte prüfen",
});
step("Admin schickt die Zeit mit Kommentar zurück", backRes.status === 200);
const times2Res = await call(adm, "GET", "/api/admin/times");
const times2 = await times2Res.json().catch(() => ({}));
const backRow = (times2.times || []).find((t) => t.id === stopData.shift?.id);
step(
  "Zurück-Status + Kommentar sind gespeichert",
  backRow?.approval?.status === "zurueck" && backRow?.approval?.comment === "Startzeit bitte prüfen",
);
const notifBackRes = await call(emp, "GET", "/api/notifications");
const notifBack = await notifBackRes.json().catch(() => ({}));
step(
  "Mitarbeiterin wird über die Rückgabe benachrichtigt",
  (notifBack.notifications || []).some((n) => n.kind === "time.decision"),
);
// Korrektur durch die Mitarbeiterin löscht die Entscheidung (neue Freigabe nötig).
const editRes = await call(emp, "PATCH", "/api/shifts", { id: stopData.shift?.id, action: "edit", note: "Korrigiert" });
const editData = await editRes.json().catch(() => ({}));
step(
  "Korrektur löscht die Entscheidung (neue Freigabe nötig)",
  editRes.status === 200 && editData.shift && !editData.shift.approval,
);
const approveRes = await call(adm, "PATCH", "/api/admin/times", { decision: "freigegeben", ids: [stopData.shift?.id] });
step("Admin gibt die korrigierte Zeit frei", approveRes.status === 200);
const times3Res = await call(adm, "GET", "/api/admin/times");
const times3 = await times3Res.json().catch(() => ({}));
const okRow = (times3.times || []).find((t) => t.id === stopData.shift?.id);
step("Freigabe ist gespeichert", okRow?.approval?.status === "freigegeben");
const payroll3Res = await call(adm, "GET", `/api/admin/payroll?month=${month}`);
const payroll3Text = await payroll3Res.text();
step(
  "Lohn-Vorbereitung führt freigegebene Stunden + offene Schichten",
  payroll3Res.status === 200 && payroll3Text.includes("Freigegebene Stunden") && payroll3Text.includes("Offene Schichten"),
);

// Automationen: Stand lesen, Mitarbeiter darf nicht ändern, Admin schaltet.
const autoEmpRes = await call(emp, "GET", "/api/automations");
const autoEmp = await autoEmpRes.json().catch(() => ({}));
step(
  "Mitarbeiterin liest die Automationen ihrer Firma (Standard an)",
  autoEmpRes.status === 200 && autoEmp.automations?.weeklyReport === true && autoEmp.isAdmin === false,
);
const autoPutDenied = await call(emp, "PUT", "/api/automations", { weeklyReport: false });
step("Mitarbeiterin darf Automationen nicht ändern", autoPutDenied.status === 403);
const autoOffRes = await call(adm, "PUT", "/api/automations", { weeklyReport: false });
const autoOff = await autoOffRes.json().catch(() => ({}));
step("Admin schaltet die Wochenberichte aus", autoOffRes.status === 200 && autoOff.automations?.weeklyReport === false);
const weeklyBlocked = await call(emp, "POST", "/api/reports/weekly");
step("Wochenbericht wird bei ausgeschalteter Automation ehrlich verweigert", weeklyBlocked.status === 409);
const autoOnRes = await call(adm, "PUT", "/api/automations", { weeklyReport: true });
const autoOn = await autoOnRes.json().catch(() => ({}));
step("Admin schaltet die Wochenberichte wieder ein", autoOnRes.status === 200 && autoOn.automations?.weeklyReport === true);

/* 33) Feature-Paket: Schicht-Abschluss + Kontrolle + Client-Rolle */
// Abschluss direkt beim Schichtende (Zustand + Kurztext).
const coStartRes = await call(emp, "POST", "/api/shifts", { label: "Objekt E2E" });
const coStart = await coStartRes.json().catch(() => ({}));
const coStopRes = await call(emp, "PATCH", "/api/shifts", {
  id: coStart.shift?.id,
  action: "stop",
  closeout: { condition: "stark", note: "Küche stark verschmutzt" },
});
const coStop = await coStopRes.json().catch(() => ({}));
step(
  "Schicht-Abschluss wird beim Schichtende gespeichert",
  coStopRes.status === 200 && coStop.shift?.closeout?.condition === "stark" && coStop.shift?.closeout?.note === "Küche stark verschmutzt",
);
// Ungültiger Zustand wird ehrlich ignoriert; Abschluss lässt sich nachtragen.
const co2StartRes = await call(emp, "POST", "/api/shifts", { label: "Objekt E2E" });
const co2Start = await co2StartRes.json().catch(() => ({}));
const coEarlyRes = await call(emp, "PATCH", "/api/shifts", {
  id: co2Start.shift?.id,
  action: "closeout",
  closeout: { condition: "normal" },
});
step("Abschluss an laufender Schicht wird abgelehnt", coEarlyRes.status === 400);
const co2StopRes = await call(emp, "PATCH", "/api/shifts", {
  id: co2Start.shift?.id,
  action: "stop",
  closeout: { condition: "extrem" },
});
const co2Stop = await co2StopRes.json().catch(() => ({}));
step("Ungültiger Zustands-Wert wird nicht gespeichert", co2StopRes.status === 200 && !co2Stop.shift?.closeout);
const coLateRes = await call(emp, "PATCH", "/api/shifts", {
  id: co2Start.shift?.id,
  action: "closeout",
  closeout: { condition: "leicht" },
});
const coLate = await coLateRes.json().catch(() => ({}));
step("Abschluss lässt sich nach dem Schichtende nachtragen", coLateRes.status === 200 && coLate.shift?.closeout?.condition === "leicht");

// Client-Rolle: Admin lädt den Auftraggeber ein, er tritt per Code bei.
const CLI = { name: "E2E Kundin", email: `e2e-kundin-${stamp}@test.local`, password: "testpass123" };
const regCli = await register(CLI);
step("Registrieren Client", regCli.status === 200 && regCli.cookie.includes("tmax_session"));
let cli = regCli.cookie;
const inviteCliRes = await call(adm, "POST", "/api/company", { action: "invite", email: CLI.email, client: true });
const inviteCli = await inviteCliRes.json().catch(() => ({}));
step("Admin lädt den Auftraggeber als Client ein", inviteCliRes.status === 200 && inviteCli.client === true);
const compAdmRes = await call(adm, "GET", "/api/company");
const compAdm = await compAdmRes.json().catch(() => ({}));
const joinCliRes = await call(cli, "POST", "/api/company", { action: "join", code: compAdm.company?.inviteCode });
step("Client tritt per Code bei", joinCliRes.status === 200);
cli = (joinCliRes.headers.get("set-cookie") || "").split(";")[0] || cli;
const compCliRes = await call(cli, "GET", "/api/company");
const compCli = await compCliRes.json().catch(() => ({}));
step("Beitritt verleiht die Client-Rolle", compCli.myMemberRole === "client");

// Objekt anlegen + dem Client zuordnen.
const siteAddRes = await call(adm, "POST", "/api/company", {
  action: "site.add",
  name: "Objekt E2E",
  lat: 48.137,
  lng: 11.575,
  radiusM: 200,
});
const siteAdd = await siteAddRes.json().catch(() => ({}));
const e2eSite = (siteAdd.sites || []).find((s) => s.name === "Objekt E2E");
step("Admin legt das Objekt an", siteAddRes.status === 201 && Boolean(e2eSite?.id));
const siteClientRes = await call(adm, "POST", "/api/company", {
  action: "site.client",
  siteId: e2eSite?.id,
  clientEmail: CLI.email,
});
if (process.env.DBG) console.log("DBG siteclient", JSON.stringify(await siteClientRes.clone().json().catch(()=>({}))).slice(0,500));
step("Admin ordnet das Objekt dem Client zu", siteClientRes.status === 200);

// Kontrollen: Mitarbeiter gesperrt, Client trägt seine Abnahme ein.
const inspDenied = await call(emp, "GET", "/api/inspections");
step("Kontrollen für Mitarbeiter gesperrt", inspDenied.status === 403);
const inspCliRes = await call(cli, "POST", "/api/inspections", {
  site: "Objekt E2E",
  areas: [
    { label: "Büros", done: true, condition: "stark" },
    { label: "Küche", done: false },
  ],
  note: "Wöchentliche Abnahme",
  photo: PHOTO,
});
const inspCli = await inspCliRes.json().catch(() => ({}));
step(
  "Client trägt seine Kontrolle ein (mit Foto + Zustands-Skala)",
  inspCliRes.status === 201 && inspCli.inspection?.byRole === "client" && inspCli.inspection?.areas?.length === 2,
);
const inspForeignRes = await call(cli, "POST", "/api/inspections", { site: "Fremdes Objekt", areas: [{ label: "Büros", done: true }] });
step("Client kann kein fremdes Objekt kontrollieren", inspForeignRes.status === 403);
const inspAdmPostRes = await call(adm, "POST", "/api/inspections", {
  site: "Objekt E2E",
  areas: [{ label: "Sanitärbereiche", done: true, condition: "normal" }],
});
const inspAdmPost = await inspAdmPostRes.json().catch(() => ({}));
step("Admin trägt seinen Rundgang ein", inspAdmPostRes.status === 201 && inspAdmPost.inspection?.byRole === "admin");
const inspAdmRes = await call(adm, "GET", "/api/inspections");
const inspAdm = await inspAdmRes.json().catch(() => ({}));
step(
  "Admin sieht beide Kontrollen des Objekts",
  (inspAdm.inspections || []).filter((i) => i.site === "Objekt E2E").length >= 2,
);
const inspCliListRes = await call(cli, "GET", "/api/inspections");
const inspCliList = await inspCliListRes.json().catch(() => ({}));
step(
  "Client sieht die Historie seines Objekts (eigene + Rundgang)",
  inspCliListRes.status === 200 &&
    (inspCliList.inspections || []).filter((i) => i.site === "Objekt E2E").length >= 2 &&
    (inspCliList.sites || []).some((s) => s.name === "Objekt E2E"),
);
// Rollenwechsel zurück zum Mitarbeiter sperrt die Kontrollen wieder.
const roleBackRes = await call(adm, "POST", "/api/company", { action: "member.role", email: CLI.email, memberRole: "worker" });
step("Admin macht den Client zum Mitarbeiter", roleBackRes.status === 200);
const inspNowDenied = await call(cli, "GET", "/api/inspections");
step("Als Mitarbeiter sind Kontrollen wieder gesperrt", inspNowDenied.status === 403);
const roleClientRes = await call(adm, "POST", "/api/company", { action: "member.role", email: CLI.email, memberRole: "client" });
step("Admin stellt die Client-Rolle wieder her", roleClientRes.status === 200);

/* 34) Einladungslinks: erstellen → Vorschau ohne Konto → Beitritt setzt
   Firma + Rolle → Widerruf sperrt. Plus: Der OAuth-Start behält die
   Einladung auch in der ehrlichen „wird eingerichtet"-Rückleitung. */
const linkCreateRes = await call(adm, "POST", "/api/company", { action: "invite.link", role: "worker" });
const linkCreate = await linkCreateRes.json().catch(() => ({}));
step("Admin erstellt einen Mitarbeiter-Einladungslink", linkCreateRes.status === 201 && Boolean(linkCreate.token));
const workerToken = linkCreate.token;

const infoAnonRes = await fetch(`${BASE}/api/invite/${workerToken}`);
const infoAnon = await infoAnonRes.json().catch(() => ({}));
step(
  "Einladungs-Vorschau ohne Konto zeigt Firma + Einladenden",
  infoAnonRes.status === 200 &&
    infoAnon.status === "ok" &&
    infoAnon.role === "worker" &&
    Boolean(infoAnon.companyName) &&
    Boolean(infoAnon.inviterName) &&
    infoAnon.viewer?.loggedIn === false,
);

const LW = { name: "E2E Link-Werker", email: `e2e-link-${stamp}@test.local`, password: "testpass123" };
const regLw = await register(LW);
step("Registrieren Link-Mitarbeiter", regLw.status === 200 && regLw.cookie.includes("tmax_session"));
let lw = regLw.cookie;
const invAcceptRes = await call(lw, "POST", `/api/invite/${workerToken}`);
const invAccept = await invAcceptRes.json().catch(() => ({}));
lw = (invAcceptRes.headers.get("set-cookie") || "").split(";")[0] || lw;
step("Beitritt per Link setzt die Mitarbeiter-Rolle", invAcceptRes.status === 200 && invAccept.memberRole === "worker");
const compLwRes = await call(lw, "GET", "/api/company");
const compLw = await compLwRes.json().catch(() => ({}));
step(
  "Link-Beitritt ordnet der richtigen Firma zu",
  compLw.company?.id === compAdm.company?.id && compLw.myMemberRole === "worker",
);
const acceptAgainRes = await call(lw, "POST", `/api/invite/${workerToken}`);
const invAcceptAgain = await acceptAgainRes.json().catch(() => ({}));
step("Erneuter Beitritt ist idempotent (alreadyMember)", acceptAgainRes.status === 200 && invAcceptAgain.alreadyMember === true);

const clientLinkRes = await call(adm, "POST", "/api/company", { action: "invite.link", role: "client" });
const clientLink = await clientLinkRes.json().catch(() => ({}));
step("Admin erstellt einen Auftraggeber-Einladungslink", clientLinkRes.status === 201 && Boolean(clientLink.token));
const LC = { name: "E2E Link-Kundin", email: `e2e-linkkundin-${stamp}@test.local`, password: "testpass123" };
const regLc = await register(LC);
let lc = regLc.cookie;
const acceptCliRes = await call(lc, "POST", `/api/invite/${clientLink.token}`);
const invAcceptCli = await acceptCliRes.json().catch(() => ({}));
lc = (acceptCliRes.headers.get("set-cookie") || "").split(";")[0] || lc;
step("Beitritt per Client-Link verleiht die Client-Rolle", acceptCliRes.status === 200 && invAcceptCli.memberRole === "client");
const inspLcRes = await call(lc, "GET", "/api/inspections");
step("Per Link beigetretener Client darf Kontrollen sehen", inspLcRes.status === 200);

// OAuth-Start ohne hinterlegte Schlüssel: ehrliche Rückleitung, und die
// Einladung bleibt im Query-String erhalten (Kombination Link + Google).
const oauthStartRes = await fetch(`${BASE}/api/auth/oauth/google?from=register&invite=${workerToken}`, {
  redirect: "manual",
});
const oauthLocation = oauthStartRes.headers.get("location") || "";
step(
  "OAuth-Start (nicht eingerichtet) behält die Einladung in der Rückleitung",
  oauthStartRes.status >= 300 &&
    oauthStartRes.status < 400 &&
    oauthLocation.includes("oauth=google-off") &&
    oauthLocation.includes(`invite=${workerToken}`),
);

// Widerruf: Danach zeigt die Vorschau „revoked" und der Beitritt scheitert.
const revokeRes = await call(adm, "POST", "/api/company", { action: "invite.revoke", token: workerToken });
step("Admin widerruft den Mitarbeiter-Link", revokeRes.status === 200);
const infoRevokedRes = await fetch(`${BASE}/api/invite/${workerToken}`);
const infoRevoked = await infoRevokedRes.json().catch(() => ({}));
step("Widerrufener Link zeigt den Zustand ehrlich an", infoRevoked.status === "revoked");
const LX = { name: "E2E Zu-Spät", email: `e2e-spaet-${stamp}@test.local`, password: "testpass123" };
const regLx = await register(LX);
const invAcceptRevokedRes = await call(regLx.cookie, "POST", `/api/invite/${workerToken}`);
step("Beitritt mit widerrufenem Link wird abgelehnt", invAcceptRevokedRes.status === 410);
const infoUnknownRes = await fetch(`${BASE}/api/invite/unbekanntes-token-123`);
step("Unbekannter Link liefert 404", infoUnknownRes.status === 404);
const invitesAdmRes = await call(adm, "GET", "/api/company");
const invitesAdm = await invitesAdmRes.json().catch(() => ({}));
step(
  "Admin sieht seine Links inkl. Nutzung",
  (invitesAdm.invites || []).some(
    (i) => i.token === workerToken && i.status === "revoked" && (i.usedBy || []).some((u) => u.email === LW.email),
  ),
);

/* 35) Lead-Herkunft (Messbarkeit, Lead-Audit 10. Dez. 2026):
   Registrierung speichert die Herkunft, der Einladungs-Beitritt hält
   sie am Beitritt + am Konto fest, der Code-Beitritt trägt sie nach,
   und kaputte Angaben werden serverseitig bereinigt. */
const ADM2 = { name: "E2E Herkunfts-Chef", email: `e2e-herkunft-${stamp}@test.local`, password: "testpass123" };
const SRC_ADM2 = {
  referrer: "instagram.com",
  landing: "/?utm_source=instagram&utm_medium=social&utm_campaign=e2e-test",
  utm_source: "instagram",
  utm_medium: "social",
  utm_campaign: "e2e-test",
};
const regAdm2 = await register({ ...ADM2, source: SRC_ADM2 });
step("Registrieren Herkunfts-Admin (mit Herkunft)", regAdm2.status === 200 && regAdm2.cookie.includes("tmax_session"));
const adm2 = regAdm2.cookie;
const comp2Res = await call(adm2, "POST", "/api/company", { action: "create", name: "E2E Herkunft GmbH" });
const comp2 = await comp2Res.json().catch(() => ({}));
step("Herkunfts-Admin legt seine Firma an", comp2Res.status === 201 && Boolean(comp2.company?.inviteCode));
const comp2Get = await (await call(adm2, "GET", "/api/company")).json().catch(() => ({}));
const adm2Member = (comp2Get.members || []).find((m) => m.email === ADM2.email);
step(
  "Herkunft der Registrierung ist am Konto gespeichert",
  adm2Member?.source?.utm_campaign === "e2e-test" && adm2Member?.source?.referrer === "instagram.com",
  `Quelle: ${JSON.stringify(adm2Member?.source || null)}`,
);

// Beitritt per Einladungslink MIT Herkunft: steht am Beitritt (usedBy)
// und füllt die Konto-Herkunft des neuen Mitglieds.
const link2Res = await call(adm2, "POST", "/api/company", { action: "invite.link", role: "worker" });
const link2 = await link2Res.json().catch(() => ({}));
const W2 = { name: "E2E Link-Werker", email: `e2e-linkwerker-${stamp}@test.local`, password: "testpass123" };
const regW2 = await register(W2);
const SRC_W2 = { referrer: "google.com", landing: `/einladung/${link2.token}`, utm_source: "google", utm_medium: "organic", utm_campaign: "" };
const join2Res = await call(regW2.cookie, "POST", `/api/invite/${link2.token}`, { source: SRC_W2 });
step("Beitritt per Link mit Herkunft klappt", join2Res.status === 200);
const comp2Get2 = await (await call(adm2, "GET", "/api/company")).json().catch(() => ({}));
const w2Member = (comp2Get2.members || []).find((m) => m.email === W2.email);
step(
  "Beitritts-Herkunft steht am Mitglied",
  w2Member?.source?.utm_source === "google" && w2Member?.source?.referrer === "google.com",
  `Quelle: ${JSON.stringify(w2Member?.source || null)}`,
);
const link2Entry = (comp2Get2.invites || []).find((i) => i.token === link2.token);
const w2Used = (link2Entry?.usedBy || []).find((u) => u.email === W2.email);
step("Beitritts-Herkunft steht am Link (usedBy)", w2Used?.source?.utm_source === "google");

// Code-Beitritt trägt die Herkunft nach (LX aus Abschnitt 34 hat noch keine).
const joinLxRes = await call(regLx.cookie, "POST", "/api/company", {
  action: "join",
  code: comp2.company?.inviteCode,
  source: { referrer: "", landing: "/", utm_source: "newsletter", utm_medium: "email", utm_campaign: "dezember" },
});
step("Code-Beitritt mit Herkunft klappt", joinLxRes.status === 200);
const comp2Get3 = await (await call(adm2, "GET", "/api/company")).json().catch(() => ({}));
const lxMember = (comp2Get3.members || []).find((m) => m.email === LX.email);
step(
  "Code-Beitritt trägt die Herkunft am Konto nach",
  lxMember?.source?.utm_source === "newsletter",
  `Quelle: ${JSON.stringify(lxMember?.source || null)}`,
);

// Bereinigung: Nicht-Text fällt weg, Überlänge wird auf die Kappe gekürzt.
const W3 = { name: "E2E Kaputt-Quelle", email: `e2e-kaputt-${stamp}@test.local`, password: "testpass123" };
const regW3 = await register({
  ...W3,
  source: { referrer: 42, landing: "/start", utm_source: "partner", utm_medium: "", utm_campaign: "x".repeat(500) },
});
await call(regW3.cookie, "POST", "/api/company", { action: "create", name: "E2E Kaputt GmbH" });
const comp3Get = await (await call(regW3.cookie, "GET", "/api/company")).json().catch(() => ({}));
const w3Member = (comp3Get.members || []).find((m) => m.email === W3.email);
step(
  "Herkunft wird serverseitig bereinigt (Typ + Länge)",
  w3Member?.source?.referrer === "" &&
    w3Member?.source?.utm_source === "partner" &&
    (w3Member?.source?.utm_campaign || "").length === 120,
  `Quelle: ${JSON.stringify(w3Member?.source || null)}`,
);

/* 36) Putzpläne (Betreiber-Modus): Plan je Objekt → Einsätze + Aufgaben
   entstehen automatisch und stehen in der Heute-Ansicht der Arbeitskraft. */
const planSiteRes = await call(adm, "POST", "/api/company", {
  action: "site.add",
  name: "E2E Bürohaus",
  lat: 48.137,
  lng: 11.575,
  radiusM: 200,
});
const planSiteData = await planSiteRes.json().catch(() => ({}));
const planSite = (planSiteData.sites || []).find((s) => s.name === "E2E Bürohaus");
step("Betreiber legt Objekt für den Putzplan an", planSiteRes.status === 201 && Boolean(planSite?.id));

const todayWeekday = (new Date().getDay() + 6) % 7;
const planCreateRes = await call(adm, "POST", "/api/admin/plans", {
  siteId: planSite?.id,
  title: "Reinigung E2E Bürohaus",
  weekdays: [todayWeekday],
  startTime: "07:00",
  endTime: "09:00",
  assigneeEmail: EMP.email,
  areas: [{ label: "Klo" }, { label: "Boden" }],
});
const planCreateData = await planCreateRes.json().catch(() => ({}));
const planId = planCreateData.plan?.id;
step(
  "Putzplan anlegen erzeugt sofort Einsätze",
  planCreateRes.status === 201 && Boolean(planId) && (planCreateData.created || 0) >= 1,
  `${planCreateData.created ?? 0} Einsätze`,
);

// Arbeitskraft: Aufgabe von heute mit frischer Checkliste + Einsatz im Plan.
const planTasksRes = await call(emp, "GET", "/api/tasks");
const planEmpTasks = (await planTasksRes.json().catch(() => ({}))).tasks || [];
const todayPlanTask = planEmpTasks.find((t) => t.planId === planId && t.date === day(today));
step(
  "Plan-Aufgabe steht heute bei der Arbeitskraft (Checkliste frisch)",
  Boolean(
    todayPlanTask &&
      todayPlanTask.siteName === "E2E Bürohaus" &&
      todayPlanTask.areas.length === 2 &&
      todayPlanTask.areas.every((a) => !a.done),
  ),
);
const planScheduleRes = await call(emp, "GET", "/api/schedule");
const planEntries = (await planScheduleRes.json().catch(() => ({}))).entries || [];
step(
  "Plan-Einsatz steht heute im Dienstplan der Arbeitskraft",
  planEntries.some((e) => e.planId === planId && e.date === day(today)),
);

// Betreiber-Heute: heutige Pläne je Objekt in der Admin-Übersicht.
const planOverviewRes = await call(adm, "GET", "/api/admin/overview");
const planOverview = await planOverviewRes.json().catch(() => ({}));
step(
  "Admin-Übersicht zeigt den heutigen Plan je Objekt",
  (planOverview.plansToday || []).some((p) => p.planId === planId && p.siteName === "E2E Bürohaus"),
);

// Idempotenz: erneutes Auffüllen (GET Pläne) erzeugt keine Duplikate.
const countPlanTasks = async () => {
  const r = await call(emp, "GET", "/api/tasks");
  const list = (await r.json().catch(() => ({}))).tasks || [];
  return list.filter((t) => t.planId === planId).length;
};
const beforeCount = await countPlanTasks();
await call(adm, "GET", "/api/admin/plans");
const afterCount = await countPlanTasks();
step("Erneutes Auffüllen erzeugt keine Duplikate", beforeCount >= 1 && afterCount === beforeCount, `${beforeCount} Plan-Aufgaben`);

// Pausieren entfernt die zukünftigen, unangetasteten Vorkommen.
const pauseRes = await call(adm, "PATCH", "/api/admin/plans", { action: "toggle", id: planId, active: false });
step(
  "Putzplan pausieren entfernt die kommenden Einsätze",
  pauseRes.status === 200 && (await countPlanTasks()) === 0,
);

// Aktivieren stellt sie wieder her.
const resumeRes = await call(adm, "PATCH", "/api/admin/plans", { action: "toggle", id: planId, active: true });
step(
  "Putzplan aktivieren stellt die Einsätze wieder her",
  resumeRes.status === 200 && (await countPlanTasks()) === beforeCount,
);

/* 37) Team-Chat (Bündel 3): Nachricht schicken → ungelesen beim Admin →
   Thread lesen → als gelesen markieren → Antwort zurück. */
const chatSendRes = await call(emp, "POST", "/api/chat", { toEmail: ADM.email, body: "Hallo Chef, der E2E-Chat läuft." });
step("Chat: Arbeitskraft schickt eine Nachricht", chatSendRes.status === 201);
const chatAdmRes = await call(adm, "GET", "/api/chat");
const chatAdm = await chatAdmRes.json().catch(() => ({}));
const chatConvoAdm = (chatAdm.conversations || []).find((c) => c.person?.email === EMP.email);
step(
  "Chat: Admin sieht die Konversation als ungelesen",
  Boolean(chatConvoAdm && chatConvoAdm.unread >= 1 && chatAdm.totalUnread >= 1),
  `Ungelesen: ${chatAdm.totalUnread ?? 0}`,
);
const chatThreadRes = await call(adm, "GET", `/api/chat?with=${encodeURIComponent(EMP.email)}`);
const chatThread = await chatThreadRes.json().catch(() => ({}));
step(
  "Chat: Thread enthält die Nachricht",
  (chatThread.messages || []).some((m) => (m.body || "").includes("E2E-Chat")),
);
const chatReadRes = await call(adm, "PATCH", "/api/chat", { action: "read", with: EMP.email });
step("Chat: Als gelesen markieren", chatReadRes.status === 200);
const chatAdm2 = await (await call(adm, "GET", "/api/chat")).json().catch(() => ({}));
step(
  "Chat: Ungelesen-Zähler ist danach 0",
  ((chatAdm2.conversations || []).find((c) => c.person?.email === EMP.email)?.unread || 0) === 0,
);
await call(adm, "POST", "/api/chat", { toEmail: EMP.email, body: "Alles klar, danke!" });
const chatEmp = await (await call(emp, "GET", "/api/chat")).json().catch(() => ({}));
step("Chat: Antwort erscheint bei der Arbeitskraft als ungelesen", (chatEmp.totalUnread || 0) >= 1);

/* 38) Materialbestellung (Bündel 3): einreichen → Admin sieht sie →
   Status „bestellt" → Arbeitskraft sieht den Status, darf ihn nicht setzen. */
const matCreateRes = await call(emp, "POST", "/api/materials", {
  siteName: "E2E Grundobjekt",
  items: [
    { label: "Allzweckreiniger", qty: "5 Flaschen" },
    { label: "Müllbeutel 120 l", qty: "2 Rollen" },
  ],
  note: "Für das E2E Bürohaus",
});
const matCreate = await matCreateRes.json().catch(() => ({}));
if (process.env.DBG) console.log("DBG mat", matCreateRes.status, JSON.stringify(matCreate).slice(0,300));
step("Material: Bestellung einreichen", matCreateRes.status === 201 && matCreate.order?.status === "offen");
const matAdm = await (await call(adm, "GET", "/api/materials")).json().catch(() => ({}));
step(
  "Material: Admin sieht die Bestellung mit Positionen",
  (matAdm.orders || []).some((o) => o.id === matCreate.order?.id && o.items.length === 2),
);
const matStatusRes = await call(adm, "PATCH", "/api/materials", { action: "status", id: matCreate.order?.id, status: "bestellt" });
step("Material: Admin setzt den Status auf „bestellt\"", matStatusRes.status === 200);
const matEmp = await (await call(emp, "GET", "/api/materials")).json().catch(() => ({}));
step(
  "Material: Arbeitskraft sieht den neuen Status",
  (matEmp.orders || []).find((o) => o.id === matCreate.order?.id)?.status === "bestellt",
);
const matForbiddenRes = await call(emp, "PATCH", "/api/materials", { action: "status", id: matCreate.order?.id, status: "erledigt" });
step("Material: Arbeitskraft darf den Status nicht setzen (403)", matForbiddenRes.status === 403);

/* 38b) Unfallmeldung (17.12.2026): Arbeitskraft meldet mit Foto → Admin bekommt Hinweis, sieht Foto,
   setzt Stand → Arbeitskraft wird benachrichtigt; Stand setzen bleibt Admin-Sache. */
const TINY = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const incRes = await call(emp, "POST", "/api/incidents", {
  kind: "unfall", siteName: "E2E Grundobjekt", description: "Auf der nassen Treppe ausgerutscht", injury: "Handgelenk verstaucht",
  severity: "mittel", care: "arzt", careName: "Dr. Test", unfit: true, photos: [TINY, "kein-bild"],
});
const inc = await incRes.json().catch(() => ({}));
step("Unfall: Meldung mit Foto einreichen", incRes.status === 201 && inc.incident?.status === "neu" && inc.incident?.photoCount === 1);
const incEmpty = await call(emp, "POST", "/api/incidents", { kind: "unfall", description: "  " });
step("Unfall: ohne Beschreibung wird abgelehnt (400)", incEmpty.status === 400);
const incAdm = await (await call(adm, "GET", "/api/incidents")).json().catch(() => ({}));
step("Unfall: Admin sieht die Meldung (Liste ohne Foto-Daten)", (incAdm.incidents || []).some((i) => i.id === inc.incident?.id && i.photoCount === 1 && !i.photos));
const incOne = await (await call(adm, "GET", `/api/incidents?id=${inc.incident?.id}`)).json().catch(() => ({}));
step("Unfall: Admin öffnet die Meldung mit Foto", incOne.incident?.photos?.length === 1);
const incNote = await (await call(adm, "GET", "/api/notifications")).json().catch(() => ({}));
step("Unfall: Admin bekommt einen Hinweis", (incNote.notifications || []).some((n) => n.kind === "incident.new" && /Wichtig/.test(n.title)));
const incForbid = await call(emp, "PATCH", "/api/incidents", { id: inc.incident?.id, status: "abgeschlossen" });
step("Unfall: Arbeitskraft darf den Stand nicht setzen (403)", incForbid.status === 403);
const incSet = await call(adm, "PATCH", "/api/incidents", { id: inc.incident?.id, status: "versicherung", adminNote: "AZ 123" });
step("Unfall: Admin setzt „bei Versicherung gemeldet\"", incSet.status === 200);
const incEmp = await (await call(emp, "GET", "/api/incidents")).json().catch(() => ({}));
step("Unfall: Arbeitskraft sieht den neuen Stand", (incEmp.incidents || []).find((i) => i.id === inc.incident?.id)?.status === "versicherung");
const incRep = await call(adm, "GET", `/api/incidents/report?id=${inc.incident?.id}`);
const incHtml = await incRep.text();
step("Unfall: Bericht für die Versicherung öffnet sich", incRep.status === 200 && incHtml.includes("Handgelenk verstaucht") && incHtml.includes("AZ 123"));

/* 39) Formulare (Bündel 3): Admin übernimmt die Start-Vorlage
   „Übergabeprotokoll" → Arbeitskraft füllt aus → Admin sieht die
   Einreichung; Vorlagen anlegen bleibt Admin-Sache. */
const formAdoptRes = await call(adm, "POST", "/api/forms", { action: "adopt", builtinKey: "uebergabeprotokoll" });
const formAdopt = await formAdoptRes.json().catch(() => ({}));
step("Formulare: Admin übernimmt die Start-Vorlage", formAdoptRes.status === 201 && Boolean(formAdopt.template?.id));
// Werte werden über die Feld-IDs der übernommenen Vorlage eingereicht.
const objektField = (formAdopt.template?.fields || []).find((f) => f.label === "Objekt");
const zustandField = (formAdopt.template?.fields || []).find((f) => f.label === "Zustand bei Übernahme");
const formSubmitRes = await call(emp, "POST", "/api/forms", {
  action: "submit",
  templateId: formAdopt.template?.id,
  values: { [objektField?.id]: "E2E Bürohaus", [zustandField?.id]: "Gut" },
});
step("Formulare: Arbeitskraft füllt das Übergabeprotokoll aus", formSubmitRes.status === 201);
const formAdm = await (await call(adm, "GET", "/api/forms")).json().catch(() => ({}));
step(
  "Formulare: Admin sieht die Einreichung",
  (formAdm.submissions || []).some(
    (s) =>
      s.templateId === formAdopt.template?.id &&
      s.byEmail === EMP.email &&
      s.values?.[objektField?.id] === "E2E Bürohaus",
  ),
);
const formForbiddenRes = await call(emp, "POST", "/api/forms", {
  action: "template",
  name: "Eigenbau",
  fields: [{ key: "x", label: "X", type: "text" }],
});
step("Formulare: Arbeitskraft darf keine Vorlage anlegen (403)", formForbiddenRes.status === 403);

/* 40) Genehmigte Abwesenheit blockt die Plan-Materialisierung (Bündel 3):
   Antrag auf einen künftigen Plan-Tag → Genehmigung entfernt Einsatz +
   Aufgabe dieses Tages → erneutes Auffüllen stellt sie NICHT wieder her. */
const planTasksNow = (await (await call(emp, "GET", "/api/tasks")).json().catch(() => ({}))).tasks || [];
const futurePlanTask = planTasksNow
  .filter((t) => t.planId === planId && t.date > day(today))
  .sort((a, b) => a.date.localeCompare(b.date))[0];
step("Abwesenheit/Plan: künftiges Plan-Vorkommen gefunden", Boolean(futurePlanTask), futurePlanTask?.date || "—");
const blockDate = futurePlanTask?.date;
const absCreateRes = await call(emp, "POST", "/api/absences", {
  kind: "urlaub",
  from: blockDate,
  to: blockDate,
  note: "E2E Block-Test",
});
const absCreate = await absCreateRes.json().catch(() => ({}));
step("Abwesenheit/Plan: Antrag auf den Plan-Tag stellen", absCreateRes.status === 201 && Boolean(absCreate.absence?.id));
const absApproveRes = await call(adm, "PATCH", "/api/absences", { action: "decide", id: absCreate.absence?.id, decision: "genehmigt" });
step("Abwesenheit/Plan: Admin genehmigt", absApproveRes.status === 200);
const tasksAfterAbs = (await (await call(emp, "GET", "/api/tasks")).json().catch(() => ({}))).tasks || [];
const entriesAfterAbs = (await (await call(emp, "GET", "/api/schedule")).json().catch(() => ({}))).entries || [];
step(
  "Abwesenheit/Plan: Einsatz + Aufgabe dieses Tages sind entfernt",
  !tasksAfterAbs.some((t) => t.planId === planId && t.date === blockDate) &&
    !entriesAfterAbs.some((e) => e.planId === planId && e.date === blockDate),
);
await call(adm, "GET", "/api/admin/plans");
const tasksAfterRefill = (await (await call(emp, "GET", "/api/tasks")).json().catch(() => ({}))).tasks || [];
step(
  "Abwesenheit/Plan: Auffüllen stellt den Tag NICHT wieder her (andere Tage bleiben)",
  !tasksAfterRefill.some((t) => t.planId === planId && t.date === blockDate) &&
    tasksAfterRefill.some((t) => t.planId === planId),
);

/* 41) Team-Kalender (Bündel 3): Der Monats-Abruf des Admins führt die
   Plan-Einsätze mit ihrer planId (Putzplan-Markierung). */
const calMonth = day(today).slice(0, 7);
const b3CalRes = await call(adm, "GET", `/api/admin/calendar?month=${calMonth}`);
const b3CalData = await b3CalRes.json().catch(() => ({}));
const b3CalEmp = (b3CalData.members || []).find((m) => m.email === EMP.email);
step(
  "Kalender: Plan-Einsätze tragen die planId im Team-Kalender",
  Boolean(b3CalEmp && b3CalEmp.entries.some((e) => e.planId === planId)),
);

/* 42) Pausen-Sichtbarkeit (Bündel 3): Pause starten/beenden erzeugt einen
   eigenen Eintrag mit Start + Ende; Admin-Zeiten führen Pausenzeit und
   Pausen-Liste getrennt; der PDF-Bericht weist die Pausenzeit aus. */
const pauseStartRes = await call(emp, "POST", "/api/shifts", { label: "Pausen-Test" });
const pauseShift = (await pauseStartRes.json().catch(() => ({}))).shift;
step("Pause: Schicht für den Pausen-Test startet", pauseStartRes.status === 201 && Boolean(pauseShift?.id));
await call(emp, "PATCH", "/api/shifts", { id: pauseShift?.id, action: "pause" });
await new Promise((r) => setTimeout(r, 1200));
await call(emp, "PATCH", "/api/shifts", { id: pauseShift?.id, action: "resume" });
const pauseStopRes = await call(emp, "PATCH", "/api/shifts", { id: pauseShift?.id, action: "stop" });
const pauseStopped = (await pauseStopRes.json().catch(() => ({}))).shift;
step(
  "Pause: Beendete Pause ist ein eigener Eintrag (Start + Ende)",
  Boolean(
    pauseStopped?.breaks?.length === 1 &&
      pauseStopped.breaks[0].startAt &&
      pauseStopped.breaks[0].endAt &&
      pauseStopped.breaks[0].endAt > pauseStopped.breaks[0].startAt,
  ),
);
const admTimes = await (await call(adm, "GET", "/api/admin/times")).json().catch(() => ({}));
const pauseRow = (admTimes.times || []).find((r) => r.id === pauseShift?.id);
step(
  "Pause: Admin-Zeiten führen Pausenzeit + Pausen-Liste getrennt",
  Boolean(pauseRow && typeof pauseRow.breakMinutes === "number" && pauseRow.breaks?.length === 1),
);
const pausePdfRes = await fetch(`${BASE}/api/export?format=pdf`, { headers: { Cookie: emp } });
const pausePdfBuf = Buffer.from(await pausePdfRes.arrayBuffer());
let pausePdfText = "";
{
  const { inflateSync } = await import("zlib");
  const raw = pausePdfBuf.toString("latin1");
  const chunks = [raw];
  let idx = 0;
  while (true) {
    const s = raw.indexOf("stream", idx);
    if (s < 0) break;
    const startAt = s + 6 + (raw[s + 6] === "\r" ? 2 : 1);
    const end = raw.indexOf("endstream", startAt);
    if (end < 0) break;
    try {
      chunks.push(inflateSync(pausePdfBuf.subarray(startAt, end)).toString("latin1"));
    } catch { /* unkomprimierter Stream */ }
    idx = end + 9;
  }
  pausePdfText = [...chunks.join("\n").matchAll(/<([0-9a-fA-F]+)>\s*Tj/g)]
    .map((m) => Buffer.from(m[1], "hex").toString("latin1"))
    .join(" ");
}
step("Pause: PDF-Bericht weist die Pausenzeit getrennt aus", pausePdfText.includes("Pausenzeit"));

/* 43) Mitarbeiter-Zugang PASSWORTLOS (Umbau 11.12.2026, Stefan
   14:26 Uhr): Admin legt den Mitarbeiter an → der meldet sich mit
   E-Mail + Einmal-Code an (kein Passwort-Feld mehr, /api/auth/login
   ist abgeschaltet) → falscher Code wird abgelehnt → Geräte-Sitzung
   ist sichtbar und einzeln abmeldbar. */
const NEWBIE = { name: "E2E Neu Kollege", email: `e2e-neu-${stamp}@test.local` };
const memberCreateRes = await call(adm, "POST", "/api/admin/members", NEWBIE);
const memberCreate = await memberCreateRes.json().catch(() => ({}));
step(
  "Zugang: Admin legt Mitarbeiter an (Konto + Firma, ohne Passwort-Vergabe)",
  memberCreateRes.status === 201 && Boolean(memberCreate.member?.email),
  `Mail ${memberCreate.member?.email || "—"}`,
);
const pwLoginRes = await fetch(`${BASE}/api/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ identifier: NEWBIE.email, password: "irgendwas-123" }),
});
step("Zugang: Passwort-Login ist abgeschaltet (410, Code-Login statt Passwort)", pwLoginRes.status === 410);
const newbieCode = await requestCode(NEWBIE.email);
step("Zugang: Anmelde-Code wird ausgestellt (Dev-Echo auf dem Testserver)", /^\d{6}$/.test(newbieCode));
const wrongCodeRes = await fetch(`${BASE}/api/auth/code/verify`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: NEWBIE.email, code: newbieCode === "000000" ? "111111" : "000000" }),
});
step("Zugang: Falscher Code wird abgelehnt (kein Cookie)", wrongCodeRes.status === 401 && !(wrongCodeRes.headers.get("set-cookie") || "").includes("tmax_session"));
const newbieLogin = await codeLogin(NEWBIE.email);
step("Zugang: Code-Login klappt und setzt die Session", newbieLogin.status === 200 && newbieLogin.cookie.includes("tmax_session"));
const newbieTasks = await (await call(newbieLogin.cookie, "GET", "/api/tasks")).json().catch(() => ({}));
step("Zugang: Neuer Mitarbeiter landet als Arbeitskraft in der Firma (Scope own)", newbieTasks.scope === "own");
const sessionsRes = await call(newbieLogin.cookie, "GET", "/api/auth/sessions");
const sessionsData = await sessionsRes.json().catch(() => ({}));
step(
  "Sitzungen: Geräte-Übersicht zeigt die aktuelle Sitzung",
  sessionsRes.status === 200 && (sessionsData.sessions || []).some((x) => x.current),
  `${(sessionsData.sessions || []).length} Sitzung(en)`,
);
const newbieSecond = await codeLogin(NEWBIE.email);
const sessions2 = await (await call(newbieLogin.cookie, "GET", "/api/auth/sessions")).json().catch(() => ({}));
const otherSession = (sessions2.sessions || []).find((x) => !x.current);
const revokeOtherRes = otherSession
  ? await call(newbieLogin.cookie, "DELETE", "/api/auth/sessions", { sid: otherSession.sid })
  : null;
const revokedCheck = otherSession ? await call(newbieSecond.cookie, "GET", "/api/tasks") : null;
step(
  "Sitzungen: Einzelnes Gerät abmelden wirkt (dessen Session ist tot)",
  Boolean(revokeOtherRes && revokeOtherRes.status === 200 && revokedCheck && revokedCheck.status === 401),
);
const resetRes = await call(adm, "PATCH", "/api/admin/members", { action: "resetAccess", email: NEWBIE.email });
step("Zugang: Admin kann den Zugang zurücksetzen (Willkommens-Mail neu)", resetRes.status === 200);
const newbieRelogin = await codeLogin(NEWBIE.email);
step("Zugang: Nach dem Zurücksetzen geht der Code-Login weiter", newbieRelogin.status === 200 && newbieRelogin.cookie.includes("tmax_session"));

// Vercel Analytics hängt im Root-Layout: Die Komponente injiziert ihr
// Script clientseitig — prüfbar ist deshalb das ausgelieferte Layout-
// Bundle der Startseite, das den Insights-Loader enthalten muss. (Das
// Script selbst liefert erst Vercel unter /_vercel/insights aus.)
const homeHtml = await (await fetch(`${BASE}/`)).text().catch(() => "");
const chunkUrls = [...new Set([...homeHtml.matchAll(/\/_next\/static\/chunks\/[A-Za-z0-9_\-./]+\.js/g)].map((m) => m[0]))];
let analyticsWired = false;
for (const chunkUrl of chunkUrls) {
  const chunk = await (await fetch(`${BASE}${chunkUrl}`)).text().catch(() => "");
  if (chunk.includes("_vercel/insights")) {
    analyticsWired = true;
    break;
  }
}
step("Vercel-Analytics-Loader steckt im Layout-Bundle", analyticsWired);

/* 44) Bündel 7 — Gesundheits-Endpunkt (öffentlich, ohne Geheimnisse) */
const healthRes = await fetch(`${BASE}/api/health`);
const health = await healthRes.json().catch(() => ({}));
step("Backend: Gesundheits-Endpunkt antwortet", healthRes.status === 200 && health.ok === true && health.app === "schifta");
step(
  "Backend: Gesundheit zeigt Modi statt Geheimnisse",
  ["memory", "blob", "file", "postgres"].includes(health.data?.backend) &&
    typeof health.data?.durable === "boolean" &&
    typeof health.mail?.configured === "boolean" &&
    !JSON.stringify(health).includes("RESEND_API_KEY") &&
    !JSON.stringify(health).includes("AUTH_SECRET"),
);

/* 45) Bündel 7 — Job-Endpunkt ist ohne Geheimnis geschlossen */
const jobsAnonRes = await fetch(`${BASE}/api/jobs/run`, { method: "POST" });
step(
  "Backend: Job-Endpunkt ohne Secret geschlossen (401/503, nie 200)",
  jobsAnonRes.status === 401 || jobsAnonRes.status === 503,
  `Status ${jobsAnonRes.status}`,
);

/* 46) Bündel 7 — Admin-Systemstatus zeigt den Backend-Zustand */
const sys7Res = await call(adm, "GET", "/api/admin/system");
const sys7 = await sys7Res.json().catch(() => ({}));
step(
  "Backend: Systemstatus mit Warteschlange + Secret-Stärke + Cron",
  sys7Res.status === 200 &&
    typeof sys7.mailQueue?.pending === "number" &&
    typeof sys7.authSecretStrong === "boolean" &&
    typeof sys7.cronConfigured === "boolean" &&
    ["memory", "blob", "file", "postgres"].includes(sys7.dataBackend),
);

/* 47) Bündel 7 — Mail-Warteschlange: Willkommens-Mail des neuen Zugangs
   liegt (ohne RESEND_API_KEY auf dem Testserver) als wartender Eintrag
   in der Warteschlange, statt verloren zu gehen. */
step(
  "Backend: Mindestens eine Mail wartet in der Warteschlange (kein Schlüssel auf dem Testserver)",
  typeof sys7.mailQueue?.pending === "number" && (sys7.mailConfigured || sys7.mailQueue.pending >= 1),
  `pending=${sys7.mailQueue?.pending}`,
);

/* 48) Passwortlos-Sicherheit: Falsche Codes zählen — nach 5
   Fehlversuchen ist der Code verbrannt und das Konto kurz gesperrt;
   ein Passwort-Login existiert nicht mehr (410). */
const ghostMail = `e2e-ghost-${stamp}@test.local`;
await requestCode(ghostMail);
let wrongStatuses = [];
for (let i = 0; i < 6; i += 1) {
  const r = await fetch(`${BASE}/api/auth/code/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: ghostMail, code: "999999" }),
  });
  wrongStatuses.push(r.status);
}
step(
  "Sicherheit: Falsche Codes werden abgelehnt (401), nie eine Session",
  wrongStatuses.every((x) => x === 401),
  wrongStatuses.join(","),
);
const ghostCode2 = await requestCode(ghostMail);
const ghostVerify = await fetch(`${BASE}/api/auth/code/verify`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: ghostMail, code: ghostCode2 || "123456" }),
});
step(
  "Sicherheit: Nach 5 Fehlversuchen ist das Konto gesperrt (auch neuer Code hilft nicht sofort)",
  ghostVerify.status === 401 && !(ghostVerify.headers.get("set-cookie") || "").includes("tmax_session"),
  `Status ${ghostVerify.status}`,
);

/* 49) Bündel 8 — Lohn-Export mit Zuschlägen: eigene Testperson (PAY),
   genau EINE Schicht gestern 21:00–23:00 Uhr (Europe/Berlin, per
   Geräte-Zeit gesetzt) → Nacht-Zuschlag exakt prüfbar; Sonn-/Feiertag
   rechnet der Test selbst nach (Wochentag per Intl, Feiertage Bayern
   mit Oster-Formel). */
function berlinParts(instant) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Berlin", hour12: false,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", weekday: "short",
  }).formatToParts(instant);
  const p = {};
  for (const part of parts) p[part.type] = part.value;
  return p;
}
function berlinDateStr(instant) {
  const p = berlinParts(instant);
  return `${p.year}-${p.month}-${p.day}`;
}
function berlinToUtc(dateStr, hhmm) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  let guess = Date.UTC(y, m - 1, d, hh, mm);
  for (let i = 0; i < 3; i += 1) {
    const p = berlinParts(new Date(guess));
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
    guess += Date.UTC(y, m - 1, d, hh, mm) - asUtc;
  }
  return new Date(guess).toISOString();
}
function isBavarianHoliday(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const fixed = new Set(["01-01", "01-06", "05-01", "08-15", "10-03", "11-01", "12-25", "12-26"]);
  if (fixed.has(`${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`)) return true;
  // Oster-Formel (Gauß) → bewegliche Feiertage Bayerns.
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, dd = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - dd - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, mm = Math.floor((a + 11 * h + 22 * l) / 451);
  const easter = new Date(Date.UTC(y, Math.floor((h + l - 7 * mm + 114) / 31) - 1, ((h + l - 7 * mm + 114) % 31) + 1));
  const movable = [-2, 1, 39, 50, 60].map((off) => {
    const t = new Date(easter.getTime() + off * 86400_000);
    return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
  });
  return movable.includes(dateStr);
}
const PAY = { name: "E2E Lohn", email: `e2e-lohn-${stamp}@test.local`, password: "testpass123" };
const regPay = await register(PAY);
step("Lohn: Testperson registriert", regPay.status === 200 && regPay.cookie.includes("tmax_session"));
const joinPayRes = await call(regPay.cookie, "POST", "/api/company", { action: "join", code: companyData.company?.inviteCode });
const pay = (joinPayRes.headers.get("set-cookie") || "").split(";")[0] || regPay.cookie;
step("Lohn: Testperson tritt der Firma bei", joinPayRes.status === 200);
const payDay = berlinDateStr(new Date(Date.now() - 24 * 3600_000));
const payStartRes = await call(pay, "POST", "/api/shifts", { label: "Lohn-Test", offlineCapture: true, clientAt: berlinToUtc(payDay, "21:00") });
const payShift = (await payStartRes.json().catch(() => ({}))).shift;
step("Lohn: Schicht mit Geräte-Zeit (21:00 Berlin) gestartet", payStartRes.status === 201 && Boolean(payShift?.id));
const payStopRes = await call(pay, "PATCH", "/api/shifts", { id: payShift?.id, action: "stop", offlineCapture: true, clientAt: berlinToUtc(payDay, "23:00") });
step("Lohn: Schicht um 23:00 Berlin gestoppt", payStopRes.status === 200 && (await payStopRes.json().catch(() => ({}))).shift?.status === "done");
const payApproveRes = await call(adm, "PATCH", "/api/admin/times", { decision: "freigegeben", ids: [payShift?.id] });
step("Lohn: Admin gibt die Schicht frei", payApproveRes.status === 200);
// Lohn und Anstellung anderer stehen im Vertrag (Änderung nur mit Zustimmung): Der Test legt den Vertragsstand direkt im Dateispeicher an.
if (process.env.E2E_DATA_DIR) {
  const { readFileSync: rf, writeFileSync: wf } = await import("node:fs");
  const uf = `${process.env.E2E_DATA_DIR}/tmax/users/${encodeURIComponent(PAY.email)}.json`;
  try { const u = JSON.parse(rf(uf, "utf8")); u.payroll = { hourlyRate: 20, employmentKind: "Minijob" }; wf(uf, JSON.stringify(u)); } catch {}
}
const paySettingsPut = await call(adm, "PUT", "/api/admin/payroll/settings", {
  settings: { nightPct: 25, sundayPct: 50, holidayPct: 100, nightFrom: "20:00", nightTo: "06:00" },
  profiles: [{ email: PAY.email, payroll: { hourlyRate: 20, employmentKind: "Minijob" }, qualifications: ["Büroreinigung"] }],
});
step("Lohn: Zuschlags-Regeln + Stammdaten gespeichert", paySettingsPut.status === 200);
const paySettingsGet = await (await call(adm, "GET", "/api/admin/payroll/settings")).json().catch(() => ({}));
const payProfile = (paySettingsGet.profiles || []).find((p) => p.email === PAY.email);
step(
  "Lohn: Einstellungen + Profil lesbar (Satz, Art, Qualifikation)",
  paySettingsGet.settings?.nightPct === 25 &&
    payProfile?.payroll?.hourlyRate === 20 &&
    payProfile?.payroll?.employmentKind === "Minijob" &&
    (payProfile?.qualifications || []).includes("Büroreinigung"),
);
const paySettingsDenied = await call(emp, "PUT", "/api/admin/payroll/settings", { settings: { nightPct: 1 } });
step("Lohn: Mitarbeiter darf keine Lohn-Regeln ändern", paySettingsDenied.status === 403);
const payMonth = payDay.slice(0, 7);
const payCsvRes = await fetch(`${BASE}/api/admin/payroll/export?month=${payMonth}&format=csv`, { headers: { Cookie: adm } });
const payCsv = await payCsvRes.text();
const payRow = payCsv.split("\n").find((l) => l.includes(PAY.email))?.split(";");
const paySunday = berlinParts(new Date(berlinToUtc(payDay, "12:00"))).weekday === "Sun";
const payHoliday = isBavarianHoliday(payDay);
const dec2 = (v) => v.toFixed(2).replace(".", ",");
const payExpectedSum = 40 + 10 + (paySunday ? 20 : 0) + (payHoliday ? 40 : 0);
step(
  "Lohn: CSV ist als Lohnbüro-Export gekennzeichnet (keine DATEV-Behauptung)",
  payCsvRes.status === 200 && payCsv.startsWith("# Lohn-Export für das Lohnbüro"),
);
step(
  "Lohn: CSV-Zeile mit Nacht-/Sonntags-/Feiertags-Aufschlüsselung + Beträgen",
  Boolean(payRow) &&
    payRow[2] === "Minijob" &&
    payRow[3] === "20,00" &&
    payRow[7] === "2,00" &&
    payRow[8] === "2,00" &&
    payRow[9] === (paySunday ? "2,00" : "0,00") &&
    payRow[10] === (payHoliday ? "2,00" : "0,00") &&
    payRow[16] === "40,00" &&
    payRow[17] === "10,00" &&
    payRow[18] === (paySunday ? "20,00" : "0,00") &&
    payRow[19] === (payHoliday ? "40,00" : "0,00") &&
    payRow[20] === dec2(payExpectedSum),
  payRow ? payRow.join(" | ") : "Zeile fehlt",
);
const payPdfRes = await fetch(`${BASE}/api/admin/payroll/export?month=${payMonth}&format=pdf`, { headers: { Cookie: adm } });
const payPdfHead = Buffer.from(await payPdfRes.arrayBuffer()).subarray(0, 4).toString("latin1");
step("Lohn: PDF-Übersicht wird erzeugt", payPdfRes.status === 200 && payPdfHead === "%PDF");

/* 50) Bündel 8 — Unterschriebener Arbeitsschein: Mitarbeiter-Unterschrift
   auf der Schicht (Name Pflicht) + Rundgang-Abschluss mit Unterschrift;
   der Admin sieht den Status in der Zeiten-Liste. */
const empSignBad = await call(emp, "PATCH", "/api/shifts", { id: stopData.shift?.id, action: "signEmployee", image: PHOTO });
step("Arbeitsschein: Mitarbeiter-Unterschrift ohne Namen wird abgelehnt", empSignBad.status === 400);
const empSignRes = await call(emp, "PATCH", "/api/shifts", { id: stopData.shift?.id, action: "signEmployee", name: "E2E Anna", image: PHOTO });
const empSignData = await empSignRes.json().catch(() => ({}));
step(
  "Arbeitsschein: Mitarbeiter unterschreibt digital",
  empSignRes.status === 200 && empSignData.shift?.employeeSignature?.name === "E2E Anna" && Boolean(empSignData.shift?.employeeSignature?.imageUrl),
);
const timesSignRes = await call(adm, "GET", "/api/admin/times");
const timesSign = await timesSignRes.json().catch(() => ({}));
const signRow = (timesSign.times || []).find((t) => t.id === stopData.shift?.id);
step("Arbeitsschein: Admin sieht „unterschrieben“ in der Zeiten-Liste", Boolean(signRow?.signedEmployee));
const walkSignRes = await call(emp, "POST", "/api/walkthroughs", { title: "Signatur-Test" });
const walkSign = (await walkSignRes.json().catch(() => ({}))).walk;
const walkSignBad = await call(emp, "PATCH", "/api/walkthroughs", { id: walkSign?.id, action: "finish", signature: { image: PHOTO } });
step("Arbeitsschein: Rundgang-Unterschrift ohne Namen wird abgelehnt", walkSignBad.status === 400);
const walkSignFin = await call(emp, "PATCH", "/api/walkthroughs", { id: walkSign?.id, action: "finish", signature: { name: "E2E Anna", image: PHOTO } });
step("Arbeitsschein: Rundgang mit Unterschrift abgeschlossen", walkSignFin.status === 200);
const walksRes = await call(emp, "GET", "/api/walkthroughs");
const walks = await walksRes.json().catch(() => ({}));
step(
  "Arbeitsschein: Unterschrift steht am Rundgang (mit Zeitstempel)",
  (walks.walks || []).some((w) => w.id === walkSign?.id && w.signature?.name === "E2E Anna" && Boolean(w.signature?.signedAt)),
);

/* 51) Bündel 8 — Plan-Ist-Abgleich: PAY hat am Lohn-Tag (D) eine Schicht
   21:00–23:00, aber Pläne um 08:00 und 10:00 → ein Einsatz fehlt, einer
   beginnt viel zu spät. */
await call(pay, "POST", "/api/schedule", { date: payDay, startTime: "08:00", endTime: "16:00", title: "Abgleich Eins" });
await call(pay, "POST", "/api/schedule", { date: payDay, startTime: "10:00", endTime: "12:00", title: "Abgleich Zwei" });
const devRes = await call(adm, "GET", `/api/admin/deviations?date=${payDay}`);
const dev = await devRes.json().catch(() => ({}));
const payFlags = new Set((dev.rows || []).filter((r) => r.email === PAY.email).flatMap((r) => r.flags || []));
step(
  "Plan-Ist: Abweichungen erkannt (zu spät + fehlender Einsatz)",
  devRes.status === 200 && payFlags.has("late") && payFlags.has("missing") && dev.counts?.danger >= 1,
  `Flags: ${[...payFlags].join(", ")}`,
);
const devDenied = await call(emp, "GET", `/api/admin/deviations?date=${payDay}`);
step("Plan-Ist: Für Mitarbeiter gesperrt", devDenied.status === 403);

/* 52) Bündel 8 — Vertretung bei Abwesenheit: Anna hat morgen zwei
   Einsätze; der qualifizierte Kollege (NEWBIE, Qualifikation
   „Fitnessstudio“) wird für den Fitnessstudio-Einsatz zuerst
   vorgeschlagen, übernimmt per Admin-Tipp; nach der Genehmigung bleibt
   der übernommene Einsatz bei ihm. (Das Entfernen nicht übernommener
   Plan-Einsätze bei Genehmigung prüft Abschnitt 40.) */
const tomorrow = day(new Date(Date.now() + 86400_000));
const coverE1Res = await call(emp, "POST", "/api/schedule", { date: tomorrow, startTime: "08:00", endTime: "12:00", title: "Vertretung Ziel", label: "Fitnessstudio" });
const coverE1 = (await coverE1Res.json().catch(() => ({}))).entry;
const coverE2Res = await call(emp, "POST", "/api/schedule", { date: tomorrow, startTime: "14:00", endTime: "16:00", title: "Vertretung Opfer" });
const coverE2 = (await coverE2Res.json().catch(() => ({}))).entry;
step("Vertretung: Zwei Einsätze für morgen angelegt", coverE1Res.status === 201 && coverE2Res.status === 201 && Boolean(coverE1?.id) && Boolean(coverE2?.id));
await call(adm, "PUT", "/api/admin/payroll/settings", { profiles: [{ email: NEWBIE.email, qualifications: ["Fitnessstudio"] }] });
const coverAbsRes = await call(emp, "POST", "/api/absences", { kind: "urlaub", from: tomorrow, to: tomorrow });
const coverAbs = (await coverAbsRes.json().catch(() => ({}))).absence;
step("Vertretung: Abwesenheit beantragt", coverAbsRes.status === 201 && Boolean(coverAbs?.id));
const coverGetRes = await call(adm, "GET", `/api/admin/cover?absenceId=${coverAbs?.id}`);
const coverGet = await coverGetRes.json().catch(() => ({}));
const occ1 = (coverGet.occurrences || []).find((o) => o.entry?.id === coverE1?.id);
const occ2 = (coverGet.occurrences || []).find((o) => o.entry?.id === coverE2?.id);
step(
  "Vertretung: Vorschläge mit Qualifikations-Treffer zuerst",
  coverGetRes.status === 200 && Boolean(occ2) && occ1?.suggestions?.[0]?.email === NEWBIE.email,
  occ1 ? `Top: ${occ1.suggestions?.[0]?.email} (${(occ1.suggestions?.[0]?.reasons || []).join(", ")})` : "Einsatz fehlt",
);
const coverPostRes = await call(adm, "POST", "/api/admin/cover", { absenceId: coverAbs?.id, entryId: coverE1?.id, toEmail: NEWBIE.email });
step("Vertretung: Admin bestätigt mit einem Tipp", coverPostRes.status === 200);
const newbieSched = await (await call(newbieRelogin.cookie, "GET", "/api/schedule")).json().catch(() => ({}));
step(
  "Vertretung: Einsatz hängt jetzt bei der Vertretung",
  (newbieSched.entries || []).some((e) => e.id === coverE1?.id),
);
const newbieNotifs = await (await call(newbieRelogin.cookie, "GET", "/api/notifications")).json().catch(() => ({}));
step(
  "Vertretung: Vertretung wurde benachrichtigt",
  (newbieNotifs.notifications || []).some((n) => n.kind === "cover.assigned"),
);
const coverApproveRes = await call(adm, "PATCH", "/api/absences", { action: "decide", id: coverAbs?.id, decision: "genehmigt" });
step("Vertretung: Abwesenheit genehmigt", coverApproveRes.status === 200);
const empSchedAfter = await (await call(emp, "GET", "/api/schedule")).json().catch(() => ({}));
const newbieSchedAfter = await (await call(newbieRelogin.cookie, "GET", "/api/schedule")).json().catch(() => ({}));
step(
  "Vertretung: Übernommener Einsatz bleibt nach der Genehmigung bei der Vertretung",
  !(empSchedAfter.entries || []).some((e) => e.id === coverE1?.id) &&
    (newbieSchedAfter.entries || []).some((e) => e.id === coverE1?.id),
);

/* 53) Bündel 8 — Geld-Übersicht: Annas Rechnung wird offen + gestern
   fällig gesetzt → die Admin-Übersicht zählt sie als überfällig, je
   Kunde aufgeschlüsselt; je Objekt ehrlich nicht verfügbar. */
const invList = await (await call(emp, "GET", "/api/invoices")).json().catch(() => ({}));
const moneyInv = (invList.invoices || [])[0];
step("Geld: Ausgangs-Rechnung vorhanden", Boolean(moneyInv?.id));
if (moneyInv && moneyInv.status !== "open") {
  await call(emp, "PATCH", "/api/invoices", { id: moneyInv.id, action: "status", status: "open" });
}
const yesterday = day(new Date(Date.now() - 86400_000));
const dueRes = await call(emp, "PATCH", "/api/invoices", { id: moneyInv?.id, action: "dueDate", dueDate: yesterday });
const dueData = await dueRes.json().catch(() => ({}));
step("Geld: Fälligkeitsdatum gesetzt", dueRes.status === 200 && dueData.invoice?.dueDate === yesterday);
const moneyRes = await call(adm, "GET", "/api/admin/money");
const money = await moneyRes.json().catch(() => ({}));
const moneyRow = (money.openInvoices || []).find((i) => i.id === moneyInv?.id);
const moneyClient = (money.byClient || []).find((c) => c.client === moneyInv?.client);
step(
  "Geld: Übersicht zählt die Rechnung als überfällig (gesamt + je Kunde)",
  moneyRes.status === 200 &&
    money.totals?.overdueCount >= 1 &&
    moneyRow?.overdue === true &&
    typeof moneyClient?.overdue === "number" &&
    moneyClient.overdue >= (moneyInv?.totalGross || 0),
  `Überfällig: ${money.totals?.overdueCount} / ${money.totals?.overdueSum}`,
);
step("Geld: Objekt-Aufschlüsselung ehrlich als nicht verfügbar markiert", money.byObjectAvailable === false);
const moneyDenied = await call(emp, "GET", "/api/admin/money");
step("Geld: Für Mitarbeiter gesperrt", moneyDenied.status === 403);

/* 54) Bündel 10 — Zeit-Nachtrag: Anna reicht eine vergessene Zeit ein
   → steht ausstehend beim Admin → Ablehnung braucht einen Hinweis und
   erzeugt KEINE Schicht → zweiter Antrag wird freigegeben und steht
   als „nachgetragen" im Stundenzettel (Netto = Brutto − Pause) und
   im PDF; die Admin-Zeiten tragen die Markierung mit. */
const corrDate = day(new Date(Date.now() - 2 * 86400_000));
const corrNoReason = await call(emp, "POST", "/api/corrections", {
  date: corrDate, startTime: "07:00", endTime: "11:00", breakMinutes: 15,
});
step("Nachtrag: Ohne Grund abgelehnt (400)", corrNoReason.status === 400);
const corr1Res = await call(emp, "POST", "/api/corrections", {
  date: corrDate, label: "Nachtrag-Objekt", startTime: "07:00", endTime: "11:00",
  breakMinutes: 15, reason: "Schichtstart vergessen",
});
const corr1 = (await corr1Res.json().catch(() => ({}))).correction;
step("Nachtrag: Antrag steht ausstehend", corr1Res.status === 201 && corr1?.status === "ausstehend");
const admCorr = await (await call(adm, "GET", "/api/admin/corrections")).json().catch(() => ({}));
step(
  "Nachtrag: Beim Admin ausstehend sichtbar",
  (admCorr.corrections || []).some((c) => c.id === corr1?.id && c.status === "ausstehend"),
);
const shiftsBefore = await (await call(emp, "GET", "/api/shifts")).json().catch(() => ({}));
step(
  "Nachtrag: Vor Freigabe keine Schicht im Stundenzettel",
  !(shiftsBefore.shifts || []).some((s) => s.correctionId === corr1?.id),
);
const rejNoNote = await call(adm, "PATCH", "/api/admin/corrections", { id: corr1?.id, decision: "abgelehnt" });
step("Nachtrag: Ablehnung ohne Hinweis scheitert (400)", rejNoNote.status === 400);
const rejRes = await call(adm, "PATCH", "/api/admin/corrections", {
  id: corr1?.id, decision: "abgelehnt", note: "Bitte Einsatz bestätigen lassen",
});
const rejData = await rejRes.json().catch(() => ({}));
step(
  "Nachtrag: Ablehnung mit Hinweis entschieden (keine Schicht)",
  rejRes.status === 200 && rejData.correction?.status === "abgelehnt" && !rejData.shiftId,
);
const empCorrAfter = await (await call(emp, "GET", "/api/corrections")).json().catch(() => ({}));
const corr1After = (empCorrAfter.corrections || []).find((c) => c.id === corr1?.id);
step(
  "Nachtrag: Kraft sieht Ablehnung + Hinweis",
  corr1After?.status === "abgelehnt" && corr1After?.decisionNote === "Bitte Einsatz bestätigen lassen",
);
const notifAfter = await (await call(emp, "GET", "/api/notifications")).json().catch(() => ({}));
step(
  "Nachtrag: Entscheidungs-Hinweis angekommen",
  (notifAfter.notifications || []).some((n) => n.kind === "correction.decision"),
);
const corr2Res = await call(emp, "POST", "/api/corrections", {
  date: corrDate, label: "Nachtrag-Objekt", startTime: "12:00", endTime: "15:30",
  breakMinutes: 30, reason: "App war leer",
});
const corr2 = (await corr2Res.json().catch(() => ({}))).correction;
const okRes = await call(adm, "PATCH", "/api/admin/corrections", { id: corr2?.id, decision: "freigegeben" });
const okData = await okRes.json().catch(() => ({}));
step("Nachtrag: Freigabe erzeugt Schicht", okRes.status === 200 && Boolean(okData.shiftId));
const shiftsAfter = await (await call(emp, "GET", "/api/shifts")).json().catch(() => ({}));
const lateShift = (shiftsAfter.shifts || []).find((s) => s.id === okData.shiftId);
step(
  "Nachtrag: Schicht nachgetragen, Netto 3 Std. (3,5 − 0,5 Pause)",
  lateShift?.lateEntry === true &&
    lateShift?.breakMinutesFixed === 30 &&
    (new Date(lateShift.endAt).getTime() - new Date(lateShift.startAt).getTime()) / 60000 - lateShift.breakMinutesFixed === 180,
);
const admTimesCorr = await (await call(adm, "GET", "/api/admin/times")).json().catch(() => ({}));
step(
  "Nachtrag: Admin-Zeiten tragen die Markierung",
  (admTimesCorr.times || []).some((t) => t.id === okData.shiftId && t.lateEntry === true),
);
const corrPdfRes = await fetch(`${BASE}/api/export?format=pdf`, { headers: { Cookie: emp } });
const corrPdfText = corrPdfRes.status === 200 ? await pdfTextOf(Buffer.from(await corrPdfRes.arrayBuffer())) : "";
step("Nachtrag: Im PDF als Nachtrag erkennbar", corrPdfText.includes("Nachtrag"));
const againRes = await call(adm, "PATCH", "/api/admin/corrections", { id: corr2?.id, decision: "freigegeben" });
step("Nachtrag: Erneute Entscheidung blockiert (409)", againRes.status === 409);

/* 55) Bündel 10 — Geräte: Admin legt ein Gerät mit überfälliger
   Wartung an (Zustand „faellig"); die Kraft sieht Geräte ohne
   Objekt-Zuordnung, darf aber keins anlegen (403); Wartungs-Termin
   in die Zukunft setzen → Zustand „ok"; Entfernen. */
const dvCreateRes = await call(adm, "POST", "/api/devices", {
  name: "E2E Scheuersauger", kind: "Reinigungsmaschine", maintenanceDate: "2020-01-15",
});
const dv1 = (await dvCreateRes.json().catch(() => ({}))).device;
step("Geräte: Admin legt Gerät an (Wartung fällig)", dvCreateRes.status === 201 && dv1?.due === "faellig", `due=${dv1?.due}`);
const dvListAdm = await (await call(adm, "GET", "/api/devices")).json().catch(() => ({}));
step("Geräte: In der Admin-Liste", (dvListAdm.devices || []).some((d) => d.id === dv1?.id));
const dvListEmp = await (await call(emp, "GET", "/api/devices")).json().catch(() => ({}));
step("Geräte: Kraft sieht unzugeordnetes Gerät", (dvListEmp.devices || []).some((d) => d.id === dv1?.id));
const dvDenied = await call(emp, "POST", "/api/devices", { name: "Verboten", kind: "Sonstiges" });
step("Geräte: Kraft darf keins anlegen (403)", dvDenied.status === 403);
/* 55b) Defekt mit Video (17.12.2026): Kraft lädt ein Video in Stücken hoch, meldet den Defekt, Admin sieht
   Video + Benachrichtigung und kann es (auch mit Range) abspielen; Auftraggeber nicht; fremdes/unbekanntes Video wird abgelehnt. */
const vidBytes = Buffer.alloc(300_000, 7);
const vidUp = "11111111-2222-3333-4444-555555555555";
const vidParts = [vidBytes.subarray(0, 150_000), vidBytes.subarray(150_000)];
let vidFile = null;
for (let i = 0; i < vidParts.length; i++) {
  const r = await call(emp, "POST", "/api/devices/video", { upload: vidUp, index: i, total: vidParts.length, name: "Video.mp4", type: "video/mp4", data: vidParts[i].toString("base64") });
  const j = await r.json().catch(() => ({}));
  if (i === vidParts.length - 1) vidFile = j.file;
}
step("Defekt-Video: Hochladen in Stücken", Boolean(vidFile?.id) && vidFile?.size === 300_000, JSON.stringify(vidFile));
const vidNoVideo = await call(emp, "POST", "/api/devices/video", { upload: "99999999-2222-3333-4444-555555555555", index: 0, total: 1, name: "x.pdf", type: "application/pdf", data: "AAAA" });
step("Defekt-Video: Kein Video wird abgelehnt (400)", vidNoVideo.status === 400);
const dvV = (await (await call(adm, "POST", "/api/devices", { name: "E2E Staubsauger", kind: "Reinigungsmaschine" })).json().catch(() => ({}))).device;
const dvBad = await call(emp, "PATCH", "/api/devices", { action: "defect", id: dvV?.id, text: "Wackelt", videoId: "00000000-0000-0000-0000-000000000000" });
step("Defekt-Video: Unbekannte Video-Kennung (400)", dvBad.status === 400);
const dvRep = await call(emp, "PATCH", "/api/devices", { action: "defect", id: dvV?.id, text: "Wackelt am Griff", videoId: vidFile?.id });
const dvRepData = await dvRep.json().catch(() => ({}));
step("Defekt-Video: Kraft meldet Defekt mit Video", dvRep.status === 201 && dvRepData.device?.defects?.[0]?.video?.id === vidFile?.id);
const dvPlay = await call(adm, "GET", `/api/devices/video?id=${vidFile?.id}`);
const dvPlayBytes = Buffer.from(await dvPlay.arrayBuffer());
step("Defekt-Video: Admin spielt es ab (300000 Bytes)", dvPlay.status === 200 && dvPlayBytes.length === 300_000);
const dvRange = await fetch(`${BASE}/api/devices/video?id=${vidFile?.id}`, { headers: { Cookie: adm, Range: "bytes=100-199" } });
step("Defekt-Video: Bereichsanfrage liefert 206 mit 100 Bytes", dvRange.status === 206 && (await dvRange.arrayBuffer()).byteLength === 100);
const dvCliPlay = await call(cli, "GET", `/api/devices/video?id=${vidFile?.id}`);
step("Defekt-Video: Auftraggeber darf nicht (404)", dvCliPlay.status === 404);
const dvChatLeak = await call(adm, "GET", `/api/chat/file?id=${vidFile?.id}`);
step("Defekt-Video: Nicht über den Chat-Weg abrufbar", dvChatLeak.status !== 200);
await call(adm, "PATCH", "/api/devices", { action: "delete", id: dvV?.id });
const dvNew = await call(emp, "POST", "/api/devices", { action: "defectNew", name: "Staubsauger Fitness", text: "Wackelt", videoId: vidFile?.id });
const dvNewData = await dvNew.json().catch(() => ({}));
step("Defekt-Video: Gerät ohne Eintrag melden (Kraft, 201)", dvNew.status === 201 && dvNewData.device?.name === "Staubsauger Fitness" && dvNewData.device?.defects?.[0]?.video?.id === vidFile?.id);
const dvNewNoName = await call(emp, "POST", "/api/devices", { action: "defectNew", name: "", text: "x" });
step("Defekt-Video: Ohne Gerätename abgelehnt (400)", dvNewNoName.status === 400);
const dvNewCli = await call(cli, "POST", "/api/devices", { action: "defectNew", name: "Hack", text: "x" });
step("Defekt-Video: Auftraggeber darf nicht melden (403)", dvNewCli.status === 403);
await call(adm, "PATCH", "/api/devices", { action: "delete", id: dvNewData.device?.id });
/* 55c) Besonderes in der Schicht (17.12.2026): Kraft startet eine Schicht, meldet „Kot auf dem Boden“ mit Video und Thema;
   die Meldung hängt automatisch an der Schicht, Admin wird benachrichtigt, Video spielt (Marke note), Auftraggeber sieht nichts. */
const spUp = "22222222-3333-4444-5555-666666666666";
const spVid = await (await call(emp, "POST", "/api/devices/video", { upload: spUp, index: 0, total: 1, name: "Boden.mp4", type: "video/mp4", data: Buffer.alloc(50_000, 3).toString("base64"), mark: "note" })).json().catch(() => ({}));
const spStart = await call(emp, "POST", "/api/shifts", { label: "Fitnessstudio", geo: { lat: 48.137, lng: 11.575, accuracy: 18 } });
const spShift = (await spStart.json().catch(() => ({}))).shift;
const spNoteRes = await call(emp, "POST", "/api/notes", { text: "Kot auf dem Boden im Flur", kind: "besonderheit", topic: "verschmutzung", videoId: spVid.file?.id });
const spNote = (await spNoteRes.json().catch(() => ({}))).note;
step("Besonderes: Meldung mit Video gespeichert (201)", spNoteRes.status === 201 && spNote?.kind === "besonderheit" && spNote?.topic === "verschmutzung" && spNote?.video?.id === spVid.file?.id, JSON.stringify(spNote || {}).slice(0, 160));
step("Besonderes: hängt automatisch an der laufenden Schicht", spNote?.ref?.type === "schicht" && spNote?.ref?.id === spShift?.id, JSON.stringify(spNote?.ref || {}));
const spNotif = await (await call(adm, "GET", "/api/notifications")).json().catch(() => ({}));
step("Besonderes: Admin wird benachrichtigt", JSON.stringify(spNotif).includes("Besonderes (Verschmutzung)"));
const spPlay = await call(adm, "GET", `/api/devices/video?id=${spVid.file?.id}`);
step("Besonderes: Admin spielt das Video ab", spPlay.status === 200 && (await spPlay.arrayBuffer()).byteLength === 50_000);
const spBadVid = await call(emp, "POST", "/api/notes", { text: "x", kind: "besonderheit", videoId: vidFile?.id });
step("Besonderes: Defekt-Video lässt sich nicht als Notiz-Video missbrauchen (400)", spBadVid.status === 400);
const spOnlyVideo = await call(emp, "POST", "/api/notes", { text: "", kind: "besonderheit", videoId: (await (await call(emp, "POST", "/api/devices/video", { upload: "33333333-3333-4444-5555-666666666666", index: 0, total: 1, name: "a.mp4", type: "video/mp4", data: "AAAA", mark: "note" })).json().catch(() => ({}))).file?.id });
step("Besonderes: nur Video ohne Text geht (201)", spOnlyVideo.status === 201);
const spCli = await call(cli, "POST", "/api/notes", { text: "x", kind: "besonderheit" });
step("Besonderes: Auftraggeber darf nicht melden (403)", spCli.status === 403);
await call(emp, "PATCH", "/api/shifts", { id: spShift?.id, action: "stop", geo: { lat: 48.137, lng: 11.575, accuracy: 20 } });
const dvUpd = await call(adm, "PATCH", "/api/devices", {
  action: "update", id: dv1?.id, name: "E2E Scheuersauger", kind: "Reinigungsmaschine", maintenanceDate: "2999-01-01",
});
const dvUpdData = await dvUpd.json().catch(() => ({}));
step("Geräte: Wartung in Zukunft → Zustand ok", dvUpd.status === 200 && dvUpdData.device?.due === "ok");
const dvDel = await call(adm, "PATCH", "/api/devices", { action: "delete", id: dv1?.id });
step("Geräte: Entfernen klappt", dvDel.status === 200);

/* 56) Bündel 10 — Dokumente: Admin lädt ein Team-Dokument hoch → die
   Kraft sieht es; ein Clients-Dokument sieht sie NICHT; Hochladen
   durch die Kraft verboten (403); HTML-Datei abgelehnt (400);
   Löschen räumt ab. */
const DOC_FILE = `data:application/pdf;base64,${Buffer.from("%PDF-1.4 E2E").toString("base64")}`;
const docRes = await call(adm, "POST", "/api/documents", {
  title: "E2E Anleitung", fileName: "anleitung.pdf", file: DOC_FILE, visibility: "team",
});
const doc1 = (await docRes.json().catch(() => ({}))).document;
step("Dokumente: Admin lädt Team-Dokument hoch", docRes.status === 201 && Boolean(doc1?.fileUrl));
const docListEmp = await (await call(emp, "GET", "/api/documents")).json().catch(() => ({}));
step("Dokumente: Kraft sieht Team-Dokument", (docListEmp.documents || []).some((d) => d.id === doc1?.id));
const docClientRes = await call(adm, "POST", "/api/documents", {
  title: "E2E Nur-Kunden", fileName: "kunden.pdf", file: DOC_FILE, visibility: "clients",
});
step("Dokumente: Clients-Dokument angelegt", docClientRes.status === 201);
const docListEmp2 = await (await call(emp, "GET", "/api/documents")).json().catch(() => ({}));
step(
  "Dokumente: Kraft sieht Clients-Dokument NICHT",
  !(docListEmp2.documents || []).some((d) => d.title === "E2E Nur-Kunden"),
);
const docDenied = await call(emp, "POST", "/api/documents", {
  title: "X", fileName: "x.pdf", file: DOC_FILE, visibility: "team",
});
step("Dokumente: Kraft darf nicht hochladen (403)", docDenied.status === 403);
const docOwn = await call(emp, "POST", "/api/documents", { title: "Mein Papier-Vertrag", fileName: "vertrag.pdf", file: DOC_FILE, personal: true, visibility: "team" });
const docOwnJson = await docOwn.json().catch(() => ({}));
const docOwnItem = docOwnJson.document || (docOwnJson.documents?.items || docOwnJson.documents || []).find?.((d) => d.title === "Mein Papier-Vertrag");
step("Dokumente: Kraft legt ein persönliches Dokument ab, es bleibt bei ihr und der Leitung", docOwn.status < 300 && (!docOwnItem || docOwnItem.visibility === "lead"), `Status ${docOwn.status}`);
// Dasselbe Dokument steht bei den Nachweisen ihrer Karte und lässt sich als PDF laden (30.12.2026).
const nwOwn = await (await call(emp, "GET", "/api/archiv/nachweise")).json().catch(() => ({}));
const nwItem = (nwOwn.nachweise || []).find((n) => n.titel === "Mein Papier-Vertrag");
const nwPdf = nwItem ? await call(emp, "GET", `/api/archiv/nachweise?id=${encodeURIComponent(nwItem.id)}`) : null;
step("Karte: das abgelegte Dokument steht bei den Nachweisen und lädt als PDF", Boolean(nwItem) && nwItem.art === "papiervertrag" && nwPdf?.status === 200 && (nwPdf.headers.get("content-type") || "").includes("pdf"), `${nwItem?.id || "fehlt"} ${nwPdf?.status || ""}`);
const docBad = await call(adm, "POST", "/api/documents", {
  title: "X", fileName: "x.html", file: "data:text/html;base64,PGI+", visibility: "team",
});
step("Dokumente: HTML-Datei abgelehnt (400)", docBad.status === 400);
const docDel = await call(adm, "PATCH", "/api/documents", { action: "delete", id: doc1?.id });
step("Dokumente: Löschen klappt", docDel.status === 200);

/* 57) Bündel 10 — Material-Kategorien: Bestellung mit Kategorie
   „geraete" wird gespeichert; ohne Angabe greift „material"; der
   Admin-Filter (?category=) liefert nur diese Kategorie. */
const matCatRes = await call(emp, "POST", "/api/materials", {
  siteName: "E2E Grundobjekt",
  items: [{ label: "E2E Ersatzbürste", qty: "2" }], category: "geraete",
});
const matCat = (await matCatRes.json().catch(() => ({}))).order;
step("Material: Kategorie wird gespeichert", matCatRes.status === 201 && matCat?.category === "geraete");
const matDefaultRes = await call(emp, "POST", "/api/materials", { siteName: "E2E Grundobjekt", items: [{ label: "E2E Reiniger", qty: "1" }] });
const matDefault = (await matDefaultRes.json().catch(() => ({}))).order;
step("Material: Ohne Angabe = Material", matDefaultRes.status === 201 && matDefault?.category === "material");
const matFilter = await (await call(adm, "GET", "/api/materials?category=geraete")).json().catch(() => ({}));
step(
  "Material: Admin-Filter nach Kategorie",
  (matFilter.orders || []).length >= 1 &&
    (matFilter.orders || []).every((o) => (o.category || "material") === "geraete"),
);

/* 58) Bündel 10 — Profil + Datenschutz: Anna ändert ihren Namen per
   /api/profile (frische Session), liest ihre Datenschutz-Übersicht
   und exportiert ihre Daten als JSON — ohne Passwort-Hash. */
const profRes = await call(emp, "PATCH", "/api/profile", { name: "E2E Anna Nachtrag" });
const profData = await profRes.json().catch(() => ({}));
step("Profil: Name geändert", profRes.status === 200 && profData.me?.name === "E2E Anna Nachtrag");
const profCookie = (profRes.headers.get("set-cookie") || "").split(";")[0];
if (profCookie.includes("tmax_session")) emp = profCookie;
const privRes = await call(emp, "GET", "/api/privacy");
const priv = await privRes.json().catch(() => ({}));
step(
  "Datenschutz: Übersicht mit Zählern",
  privRes.status === 200 && typeof priv.counts?.shifts === "number" && priv.counts.shifts >= 1,
);
const expRes = await call(emp, "POST", "/api/privacy", { action: "export" });
const expText = await expRes.text();
step(
  "Datenschutz: Export ohne Passwort-Hash",
  expRes.status === 200 && expText.includes("E2E Anna") && !expText.includes("passwordHash"),
);

/* 59) Bündel 11 — Pausen-Starts speichern ihren Standort; das Objekt
   trägt eine Adresse, die auch die Kraft über /api/company sieht. */
const b11SiteRes = await call(adm, "POST", "/api/company", {
  action: "site.add",
  name: "B11 Praxis",
  address: "Musterstraße 3, 84028 Landshut",
  lat: 48.5442,
  lng: 12.1467,
  radiusM: 250,
});
const b11SiteData = await b11SiteRes.json().catch(() => ({}));
step(
  "Bündel 11: Objekt mit Adresse angelegt",
  b11SiteRes.status === 201 &&
    (b11SiteData.sites || []).some((s) => s.name === "B11 Praxis" && s.address === "Musterstraße 3, 84028 Landshut"),
);
const b11CompEmp = await (await call(emp, "GET", "/api/company")).json().catch(() => ({}));
step(
  "Bündel 11: Kraft sieht Objekt-Adresse",
  (b11CompEmp.company?.sites || []).some((s) => s.name === "B11 Praxis" && Boolean(s.address)),
);
// Etwaige offene Schicht aus früheren Abschnitten sauber beenden.
const b11Open = await (await call(emp, "GET", "/api/shifts")).json().catch(() => ({}));
const b11Active = (b11Open.shifts || []).find((s) => s.status === "running" || s.status === "paused");
if (b11Active) {
  await call(emp, "PATCH", "/api/shifts", { id: b11Active.id, action: "stop", geo: { lat: 48.5443, lng: 12.1468, accuracy: 10 } });
}
const b11Start = await call(emp, "POST", "/api/shifts", {
  label: "B11 Praxis",
  geo: { lat: 48.5443, lng: 12.1468, accuracy: 10 },
});
const b11Shift = (await b11Start.json().catch(() => ({}))).shift;
step("Bündel 11: Schicht am Objekt gestartet", b11Start.status === 201 && Boolean(b11Shift?.id));
await call(emp, "PATCH", "/api/shifts", { id: b11Shift?.id, action: "pause", geo: { lat: 48.54435, lng: 12.1469, accuracy: 9 } });
const b11Paused = await (await call(emp, "GET", "/api/shifts")).json().catch(() => ({}));
const b11PausedShift = (b11Paused.shifts || []).find((s) => s.id === b11Shift?.id);
step(
  "Bündel 11: Pausen-Start speichert Standort",
  Math.abs((b11PausedShift?.breaks?.[0]?.startGeo?.lat ?? 0) - 48.54435) < 0.000001,
);
await call(emp, "PATCH", "/api/shifts", { id: b11Shift?.id, action: "resume", geo: { lat: 48.5444, lng: 12.147, accuracy: 9 } });
const b11Resumed = await (await call(emp, "GET", "/api/shifts")).json().catch(() => ({}));
const b11ResumedShift = (b11Resumed.shifts || []).find((s) => s.id === b11Shift?.id);
step(
  "Bündel 11: Pausen-Ende speichert Standort",
  Math.abs((b11ResumedShift?.breaks?.[0]?.endGeo?.lat ?? 0) - 48.5444) < 0.000001,
);
await call(emp, "PATCH", "/api/shifts", { id: b11Shift?.id, action: "stop", geo: { lat: 48.5443, lng: 12.1468, accuracy: 10 } });

/* 60) Bündel 11 — Admin-Live-Übersicht: Wer ist gerade im Einsatz,
   an welchem Objekt, mit Start-Standort + Bereichs-Abgleich. */
const b11Live0 = await call(emp, "POST", "/api/shifts", {
  label: "B11 Praxis",
  geo: { lat: 48.5443, lng: 12.1468, accuracy: 10 },
});
const b11LiveShift = (await b11Live0.json().catch(() => ({}))).shift;
const b11LiveRes = await call(adm, "GET", "/api/admin/live");
const b11Live = await b11LiveRes.json().catch(() => ({}));
const b11Entry = (b11Live.live || []).find((e) => e.email === EMP.email);
step(
  "Bündel 11: Live-Übersicht zeigt aktive Schicht mit Objekt-Abgleich",
  b11LiveRes.status === 200 &&
    Boolean(b11Entry) &&
    b11Entry.site?.name === "B11 Praxis" &&
    b11Entry.site?.within === true &&
    b11Entry.site?.distanceM < 250 &&
    Boolean(b11Entry.startGeo),
  b11Entry?.site ? `${b11Entry.site.distanceM} m vom Objekt` : "kein Eintrag",
);
const b11LiveDenied = await call(emp, "GET", "/api/admin/live");
step("Bündel 11: Live-Übersicht nur für Admins (403)", b11LiveDenied.status === 403);
await call(emp, "PATCH", "/api/shifts", { id: b11LiveShift?.id, action: "stop", geo: { lat: 48.5443, lng: 12.1468, accuracy: 10 } });
const b11Times = await (await call(adm, "GET", "/api/admin/times")).json().catch(() => ({}));
const b11Row = (b11Times.times || []).find((t) => t.id === b11LiveShift?.id);
step(
  "Bündel 11: Admin-Zeiten führen Start- + Stopp-Standort",
  Boolean(b11Row?.startGeo) && Boolean(b11Row?.endGeo),
);

/* 61) Bündel 11 — Exporte: CSV mit Start-/Stopp-/Pausen-Standorten,
   PDF-Export läuft mit den Standort-Zeilen. */
const b11CsvRes = await call(emp, "GET", "/api/export?format=csv");
const b11Csv = await b11CsvRes.text();
step(
  "Bündel 11: CSV-Export mit Start-Standorten",
  b11CsvRes.status === 200 &&
    b11Csv.includes("Standort Start") &&
    b11Csv.includes("Standort Stopp") &&
    b11Csv.includes("48.5443"),
);
const b11PdfRes = await call(emp, "GET", "/api/export?format=pdf");
step(
  "Bündel 11: PDF-Export läuft (200)",
  b11PdfRes.status === 200 && (b11PdfRes.headers.get("content-type") || "").includes("application/pdf"),
);

/* 62) Login-Lebenszyklus (Anforderung 11.12.2026): Konto anlegen →
   abmelden → mit denselben Daten anmelden → gleiches Konto/gleiche
   Daten. Erneut registrieren mit derselben Mail → KEIN Duplikat,
   ehrliche 409-Meldung. Falsches Passwort → 401. */
const LIFE = { name: "Lena Leben", email: "lena.leben@demo.local" };
const regLife = await register(LIFE);
step("Login-Check: Konto angelegt", regLife.status === 200 && regLife.cookie.includes("tmax_session"));
const lifeCompany = await (await call(regLife.cookie, "POST", "/api/company", { action: "create", name: "Lena Reinigung" })).json().catch(() => ({}));
step("Login-Check: Firma im ersten Konto", Boolean(lifeCompany.company?.id));
await call(regLife.cookie, "POST", "/api/auth/logout");
const lifeAnon = await call(regLife.cookie, "GET", "/api/company");
step("Login-Check: Nach Abmelden keine Session mehr", lifeAnon.status === 401);
const loginLife = await codeLogin(LIFE.email);
const lifeCookie2 = loginLife.cookie;
step("Login-Check: Erneute Anmeldung per Code klappt (passwortlos)", loginLife.status === 200 && lifeCookie2.includes("tmax_session"));
const lifeCompany2 = await (await call(lifeCookie2, "GET", "/api/company")).json().catch(() => ({}));
step(
  "Login-Check: Gleiches Konto, gleiche Daten (Firma identisch)",
  lifeCompany2.company?.id === lifeCompany.company?.id && lifeCompany2.company?.name === "Lena Reinigung",
);
const regDup = await register(LIFE);
step("Login-Check: Doppel-Registrierung wird abgelehnt (409)", regDup.status === 409);
const lifeRealCode = await requestCode(LIFE.email);
const loginWrong = await fetch(`${BASE}/api/auth/code/verify`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: LIFE.email, code: lifeRealCode === "000000" ? "111111" : "000000" }),
});
step("Login-Check: Falscher Code → 401", loginWrong.status === 401);

/* 63) Firma anlegen als Ablauf (Typeform-Daten): neues Konto ohne
   Firma → Anlegen mit Branche + Teamgröße → Profil (Logo) pflegbar. */
const SETUP = { name: "Sara Setup", email: "sara.setup@demo.local" };
const regSetup = await register(SETUP);
const setupBefore = await (await call(regSetup.cookie, "GET", "/api/company")).json().catch(() => ({}));
step("Firma-Ablauf: Neues Konto hat keine Firma", setupBefore.company === null);
const setupCreate = await call(regSetup.cookie, "POST", "/api/company", {
  action: "create",
  name: "Sara Reinigung",
  industry: "Reinigung",
  teamSize: "2–5",
});
step("Firma-Ablauf: Anlegen mit Branche + Teamgröße", setupCreate.status === 201);
const setupAfter = await (await call(regSetup.cookie, "GET", "/api/company")).json().catch(() => ({}));
step(
  "Firma-Ablauf: Branche + Teamgröße gespeichert",
  setupAfter.company?.industry === "Reinigung" && setupAfter.company?.teamSize === "2–5",
);
const logoUpdate = await call(regSetup.cookie, "POST", "/api/company", {
  action: "update",
  logoUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=",
});
step("Firma-Ablauf: Firmen-Logo speichern", logoUpdate.status === 200);
const setupLogo = await (await call(regSetup.cookie, "GET", "/api/company")).json().catch(() => ({}));
step("Firma-Ablauf: Logo wird ausgeliefert", String(setupLogo.company?.logoUrl || "").startsWith("data:image/png"));

/* 64) Admin-Live-Stunden: Summen heute/Woche/Monat je Mitarbeiter. */
const liveRes = await call(adm, "GET", "/api/admin/live");
const liveData = await liveRes.json().catch(() => ({}));
step(
  "Live-Stunden: Summen je Mitarbeiter vorhanden",
  liveRes.status === 200 &&
    Array.isArray(liveData.hours) &&
    liveData.hours.some(
      (h) => h.email === EMP.email && typeof h.todayMinutes === "number" && typeof h.weekMinutes === "number" && typeof h.monthMinutes === "number",
    ),
);

/* 65) Kunden-Bericht: erzeugen → Versand-Protokoll → Kunden-Ablage.
   Ohne RESEND_API_KEY bleibt der Versand ehrlich „queued". */
const reportSiteRes = await call(adm, "POST", "/api/company", {
  action: "site.add",
  name: "B11 Berichtspraxis",
  lat: 48.5442,
  lng: 12.1467,
  radiusM: 200,
  clientEmail: "kunde@berichtspraxis.example",
});
const reportSites = (await reportSiteRes.json().catch(() => ({}))).sites || [];
const reportSite = reportSites.find((s) => s.name === "B11 Berichtspraxis");
step("Kunden-Bericht: Objekt mit Kunden-Mail angelegt", Boolean(reportSite?.id) && reportSite.clientEmail === "kunde@berichtspraxis.example");
const monthStart = `${day(today).slice(0, 7)}-01`;
const reportCreate = await call(adm, "POST", "/api/admin/reports", { siteId: reportSite?.id, from: monthStart, to: day(today) });
const reportData = await reportCreate.json().catch(() => ({}));
step(
  "Kunden-Bericht: Erzeugt, Versand ehrlich vorgemerkt (kein Schlüssel)",
  reportCreate.status === 201 && reportData.report?.mailStatus === "queued" && Boolean(reportData.report?.documentId),
);
const reportList = await (await call(adm, "GET", "/api/admin/reports")).json().catch(() => ({}));
step(
  "Kunden-Bericht: Versand-Protokoll führt den Bericht",
  (reportList.reports || []).some((r) => r.id === reportData.report?.id && r.clientEmail === "kunde@berichtspraxis.example"),
);
const docsList = await (await call(adm, "GET", "/api/documents")).json().catch(() => ({}));
step(
  "Kunden-Bericht: Liegt als Kunden-Dokument bereit (Login-Ablage)",
  (docsList.documents || []).some((d) => d.id === reportData.report?.documentId && d.visibility === "clients"),
);

/* 66) Bündel 12 — KI-Aktions-Schicht (Endpunkte): Team-Rundnachricht
   nur für Admins, Direktnachricht + Materialbestellung für alle. */
const broadcast = await call(adm, "POST", "/api/chat", { broadcast: true, body: "E2E-Rundnachricht" });
step("KI-Aktion: Team-Nachricht (Admin) gesendet", broadcast.status === 201);
const broadcastWorker = await call(emp, "POST", "/api/chat", { broadcast: true, body: "E2E-Rundnachricht" });
step("KI-Aktion: Team-Nachricht (Mitarbeiter) verboten (403)", broadcastWorker.status === 403);
const dmRes = await call(emp, "POST", "/api/chat", { toEmail: ADM.email, body: "E2E-Direktnachricht" });
step("KI-Aktion: Direktnachricht (Mitarbeiter) gesendet", dmRes.status === 201);
const matRes = await call(emp, "POST", "/api/materials", { siteName: "E2E Grundobjekt", items: [{ label: "Besen", qty: "2" }], category: "material" });
/* 66b) Beanstandungen (23.12.2026): Leitung legt an und teilt zu, Team meldet, Stand und Rechte. */
const bstNew = await call(adm, "POST", "/api/complaints", { text: "Fugen in der Küche nicht sauber", room: "Küche", assigneeEmail: EMP.email });
const bstId = (await bstNew.clone().json().catch(() => ({}))).complaint?.id;
step("Beanstandung: Leitung legt an und teilt zu", bstNew.status === 201 && typeof bstId === "string");
const bstEmpList = await (await call(emp, "GET", "/api/complaints")).json().catch(() => ({}));
step("Beanstandung: Zuständige sieht sie, ohne Team-Liste", (bstEmpList.complaints || []).some((c) => c.id === bstId && c.status === "offen") && (bstEmpList.people || []).length === 0);
const bstWork = await call(emp, "PATCH", "/api/complaints", { id: bstId, status: "erledigt", note: "Nachgereinigt" });
step("Beanstandung: Zuständige meldet erledigt mit Rückmeldung", bstWork.status === 200 && (await bstWork.clone().json().catch(() => ({}))).complaint?.status === "erledigt");
const bstReopen = await call(emp, "PATCH", "/api/complaints", { id: bstId, status: "offen" });
step("Beanstandung: wieder öffnen darf nur die Leitung (403)", bstReopen.status === 403);
const bstOwn = await call(emp, "POST", "/api/complaints", { text: "Spiegel verschmiert", assigneeEmail: EMP.email });
const bstOwnBody = (await bstOwn.clone().json().catch(() => ({}))).complaint;
step("Beanstandung: Team meldet an die Leitung und kann nicht selbst zuteilen", bstOwn.status === 201 && bstOwnBody?.fromLead === false && !bstOwnBody?.assigneeEmail);
const bstOwnSet = await call(emp, "PATCH", "/api/complaints", { id: bstOwnBody?.id, status: "erledigt" });
step("Beanstandung: die eigene Meldung selbst erledigen geht nicht (403)", bstOwnSet.status === 403);
const bstAdm = await (await call(adm, "GET", "/api/complaints")).json().catch(() => ({}));
step("Beanstandung: Leitung sieht beide und die Rückmeldung", (bstAdm.complaints || []).filter((c) => [bstId, bstOwnBody?.id].includes(c.id)).length === 2 && (bstAdm.complaints || []).find((c) => c.id === bstId)?.note === "Nachgereinigt");
const bstEmpty = await call(adm, "POST", "/api/complaints", { text: "  " });
step("Beanstandung: ohne Text abgelehnt (400)", bstEmpty.status === 400);
const bstOut = await call(null, "GET", "/api/complaints");
step("Beanstandung: ohne Anmeldung kein Zugriff", bstOut.status === 401 || bstOut.status === 403);

/* 66a) Chat-Ausbau (22.12.2026): Ansage mit Lesebestätigung, Antwort auf eine Nachricht, Sprachnachricht. */
const annId = (await broadcast.clone().json().catch(() => ({}))).announcementId;
step("Ansage: Rundnachricht bleibt als Ansage stehen", typeof annId === "string" && annId.length === 36);
const annEmp1 = await (await call(emp, "GET", "/api/chat/ansagen")).json().catch(() => ({}));
const annMine = (annEmp1.items || []).find((a) => a.id === annId);
step("Ansage: Mitarbeiter sieht sie, noch unbestätigt, ohne Leser-Liste", Boolean(annMine) && annMine.needsMe === true && annMine.readAt === null && annMine.read === undefined && annEmp1.lead === false);
const annAdm1 = ((await (await call(adm, "GET", "/api/chat/ansagen")).json().catch(() => ({}))).items || []).find((a) => a.id === annId);
step("Ansage: Leitung sieht, wer noch fehlt", Boolean(annAdm1) && annAdm1.total >= 1 && annAdm1.read.length === 0 && annAdm1.open.some((p) => p.name.startsWith(EMP.name)));
const annOk = await call(emp, "POST", "/api/chat/ansagen", { id: annId });
const annOkBody = await annOk.json().catch(() => ({}));
step("Ansage: Mitarbeiter bestätigt Gelesen", annOk.status === 200 && typeof annOkBody.readAt === "string");
const annAgain = await (await call(emp, "POST", "/api/chat/ansagen", { id: annId })).json().catch(() => ({}));
step("Ansage: zweimal bestätigen ändert den Zeitpunkt nicht", annAgain.readAt === annOkBody.readAt);
const annAdm2 = ((await (await call(adm, "GET", "/api/chat/ansagen")).json().catch(() => ({}))).items || []).find((a) => a.id === annId);
step("Ansage: Leitung sieht die Bestätigung mit Zeitpunkt", annAdm2?.read?.some((p) => p.name.startsWith(EMP.name) && p.at === annOkBody.readAt) && !annAdm2.open.some((p) => p.name.startsWith(EMP.name)));
const annSelf = await call(adm, "POST", "/api/chat/ansagen", { id: annId });
step("Ansage: wer nicht Empfänger ist, kann nicht bestätigen (404)", annSelf.status === 404);
const annOut = await call(null, "GET", "/api/chat/ansagen");
step("Ansage: ohne Anmeldung kein Zugriff", annOut.status === 401 || annOut.status === 403);
const annEmptyRes = await call(adm, "POST", "/api/chat", { broadcast: true, body: "   " });
step("Ansage: leere Ansage wird abgelehnt (400)", annEmptyRes.status === 400);

const dmMsg = (await dmRes.clone().json().catch(() => ({}))).message;
const replyRes = await call(adm, "POST", "/api/chat", { toEmail: EMP.email, body: "Antwort darauf", replyTo: dmMsg?.id });
const replyMsg = (await replyRes.json().catch(() => ({}))).message;
step("Chat: Antwort trägt das Zitat der Nachricht", replyRes.status === 201 && replyMsg?.replyTo?.id === dmMsg?.id && replyMsg.replyTo.text === "E2E-Direktnachricht" && replyMsg.replyTo.fromName.startsWith(EMP.name));
const replyThread = await (await call(emp, "GET", `/api/chat?with=${encodeURIComponent(ADM.email)}`)).json().catch(() => ({}));
step("Chat: Zitat steht im Verlauf des Empfängers", (replyThread.messages || []).some((m) => m.id === replyMsg?.id && m.replyTo?.id === dmMsg?.id));
const replyBogus = (await (await call(adm, "POST", "/api/chat", { toEmail: EMP.email, body: "Ohne Zitat", replyTo: "00000000-0000-4000-8000-000000000000" })).json().catch(() => ({}))).message;
step("Chat: Antwort auf eine fremde/unbekannte Nachricht bekommt kein Zitat", Boolean(replyBogus) && replyBogus.replyTo === undefined);

const voiceUp = await call(emp, "POST", "/api/chat/file", { toEmail: ADM.email, upload: randomUUID(), index: 0, total: 1, name: "Sprachnachricht.webm", type: "audio/webm", secs: 7, data: Buffer.from("E2E-Ton-Daten").toString("base64") });
const voiceFile = (await voiceUp.json().catch(() => ({}))).file;
step("Sprachnachricht: Upload behält die Dauer", voiceUp.status === 200 && voiceFile?.type === "audio/webm" && voiceFile.secs === 7);
const voiceSend = await call(emp, "POST", "/api/chat", { toEmail: ADM.email, body: "", files: [voiceFile?.id] });
const voiceMsg = (await voiceSend.json().catch(() => ({}))).message;
step("Sprachnachricht: als Nachricht gesendet, Dauer dabei", voiceSend.status === 201 && voiceMsg?.files?.[0]?.secs === 7);
const voiceGet = await call(adm, "GET", `/api/chat/file?id=${voiceFile?.id}`);
step("Sprachnachricht: Empfänger kann sie abrufen (Ton, inline)", voiceGet.status === 200 && (voiceGet.headers.get("content-type") || "").startsWith("audio/webm") && (await voiceGet.text()) === "E2E-Ton-Daten");
const voiceList = await (await call(adm, "GET", "/api/chat")).json().catch(() => ({}));
step("Sprachnachricht: Liste zeigt Sprachnachricht statt Dateiname", (voiceList.conversations || []).some((c) => c.person.email === EMP.email.toLowerCase() && String(c.lastMessage?.body || "").includes("Sprachnachricht") && !String(c.lastMessage?.body).includes(".webm")));
const secsOnDoc = (await (await call(emp, "POST", "/api/chat/file", { toEmail: ADM.email, upload: randomUUID(), index: 0, total: 1, name: "a.txt", type: "text/plain", secs: 7, data: Buffer.from("x").toString("base64") })).json().catch(() => ({}))).file;
step("Sprachnachricht: Dauer nur bei Ton", Boolean(secsOnDoc) && secsOnDoc.secs === undefined);

step("KI-Aktion: Materialbestellung angelegt", matRes.status === 201);

/* 67) Kalender-API (Defekt 11.12.2026): Admin-Kalender liefert 200
   statt 400 — die Ansicht rendert immer (Monats-Raster 42 Tage). */
const b11CalFrom = day(new Date(today.getFullYear(), today.getMonth(), 1));
const b11CalToDate = new Date(today.getFullYear(), today.getMonth(), 1);
b11CalToDate.setDate(b11CalToDate.getDate() + 41);
const b11CalRes = await call(adm, "GET", `/api/admin/calendar?from=${b11CalFrom}&to=${day(b11CalToDate)}`);
step("Kalender: Admin-Kalender 200 (Monatszeitraum)", b11CalRes.status === 200);

/* 68) Google-Login (OAuth-Gerüst): ohne Env ehrliche Rückleitung,
   Callback mit falschem State → Fehlerzustand, kein Fake-Login. */
const b11OauthStart = await fetch(`${BASE}/api/auth/oauth/google`, { redirect: "manual" });
const b11OauthLoc = b11OauthStart.headers.get("location") || "";
step(
  "Google-Login: Ohne Konfiguration ehrliche Rückleitung zur Anmeldung",
  b11OauthStart.status >= 300 && b11OauthStart.status < 400 && b11OauthLoc.includes("/login") && b11OauthLoc.includes("oauth="),
);
const b11OauthCallback = await fetch(`${BASE}/api/auth/oauth/google/callback?code=test&state=falsch`, { redirect: "manual" });
const b11OauthCbLoc = b11OauthCallback.headers.get("location") || "";
step(
  "Google-Login: Callback mit falschem State → Fehlerzustand",
  b11OauthCallback.status >= 300 && b11OauthCallback.status < 400 && b11OauthCbLoc.includes("oauth=fehler"),
);


/* 69) Abmelden + Rollen (Check 11.12.2026, 04:46): Abmelden widerruft
   das Token serverseitig (altes Cookie danach wertlos); Inhaber ist
   Admin, eingeladener Mitarbeiter ist Worker (kein Admin-Zugriff). */
const revokeBefore = await call(lifeCookie2, "GET", "/api/company");
step("Abmelden/Rollen: Session vor Abmelden gültig", revokeBefore.status === 200);
await call(lifeCookie2, "POST", "/api/auth/logout");
const revokeAfter = await call(lifeCookie2, "GET", "/api/company");
step("Abmelden/Rollen: Altes Token nach Abmelden ungültig (Widerruf)", revokeAfter.status === 401);
const empCompanyView = await (await call(emp, "GET", "/api/company")).json().catch(() => ({}));
step("Abmelden/Rollen: Mitarbeiter hat memberRole worker", empCompanyView.myMemberRole === "worker");
const empAdminDenied = await call(emp, "GET", "/api/admin/overview");
step("Abmelden/Rollen: Mitarbeiter ohne Admin-Zugriff (403)", empAdminDenied.status === 403);
const admCompanyView = await (await call(adm, "GET", "/api/company")).json().catch(() => ({}));
step("Abmelden/Rollen: Inhaber ist Admin (isOwner)", admCompanyView.isOwner === true);

/* 70) Live-Standort (Opt-in): ohne Opt-in keine Übertragung; mit Opt-in
   nur während der Schicht; Admin sieht die Live-Position; Schichtende
   beendet die Übertragung nachweisbar. */
const lpOff = await call(emp, "POST", "/api/shifts/livepos", { lat: 48.5443, lng: 12.1468 });
step("Live-Standort: Ohne Opt-in abgelehnt (403)", lpOff.status === 403);
await call(emp, "PATCH", "/api/profile", { liveLocationOptIn: true });
// Seit Dezember Pflicht: die Leitung gibt den Live-Standort je Person frei.
{
  // Die Leitung schaltet den Live-Standort nicht von sich aus an (Stefan, 30.12.2026, 14:21).
  const vor = await call(adm, "POST", "/api/location-consent", { action: "decide", email: EMP.email, approve: true });
  const fuer = await call(adm, "POST", "/api/location-consent", { action: "request", email: EMP.email });
  step("Live-Standort: ohne Bitte der Kraft kann die Leitung nichts freigeben oder anfragen", vor.status === 409 && fuer.status === 403, `${vor.status} ${fuer.status}`);
}
await call(emp, "POST", "/api/location-consent", { action: "request" });
await call(adm, "POST", "/api/location-consent", { action: "decide", email: EMP.email, approve: true });
const lpState0 = await (await call(emp, "GET", "/api/shifts/livepos")).json().catch(() => ({}));
step("Live-Standort: Opt-in gespeichert", lpState0.optIn === true);
const lpStart = await call(emp, "POST", "/api/shifts", { label: "B11 Praxis", geo: { lat: 48.5443, lng: 12.1468, accuracy: 10 } });
const lpShift = (await lpStart.json().catch(() => ({}))).shift;
step("Live-Standort: Schicht gestartet", lpStart.status === 201 && Boolean(lpShift?.id));
const lpPost = await call(emp, "POST", "/api/shifts/livepos", { lat: 48.54431, lng: 12.14681 });
step("Live-Standort: Position während der Schicht angenommen", lpPost.status === 200);
const lpAdmin = await (await call(adm, "GET", "/api/admin/live")).json().catch(() => ({}));
const lpEntry = (lpAdmin.live || []).find((e) => e.email === EMP.email);
step(
  "Live-Standort: Admin sieht Live-Position",
  Boolean(lpEntry?.livePos) && Math.abs((lpEntry.livePos.lat ?? 0) - 48.54431) < 0.000001,
);
await call(emp, "PATCH", "/api/shifts", { id: lpShift?.id, action: "stop", geo: { lat: 48.5443, lng: 12.1468, accuracy: 10 } });
const lpAfterStop = await call(emp, "POST", "/api/shifts/livepos", { lat: 48.5443, lng: 12.1468 });
step("Live-Standort: Nach Schichtende keine Übertragung mehr (409)", lpAfterStop.status === 409);
const lpState1 = await (await call(emp, "GET", "/api/shifts/livepos")).json().catch(() => ({}));
step("Live-Standort: Position nach Schichtende gelöscht", lpState1.position === null && lpState1.active === null);
await call(emp, "PATCH", "/api/profile", { liveLocationOptIn: false });

/* 71) Demo-Vorschau: öffnen → Beispiel-Daten laden (Admin + laufende
   Schicht sichtbar) → Mitarbeiter-Sicht → verlassen → Login steht. */
const demoRes = await fetch(`${BASE}/api/auth/demo`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
const demoCookie = (demoRes.headers.get("set-cookie") || "").split(";")[0];
step("Demo: Zugang öffnet ohne Konto", demoRes.status === 200 && demoCookie.includes("tmax_session"));
const demoCompany = await (await call(demoCookie, "GET", "/api/company")).json().catch(() => ({}));
step("Demo: Beispiel-Firma geladen", demoCompany.company?.name === "Demo Reinigung GmbH");
const demoLive = await (await call(demoCookie, "GET", "/api/admin/live")).json().catch(() => ({}));
step("Demo: Laufende Beispiel-Schicht in der Live-Übersicht", (demoLive.live || []).length >= 1);
const demoWorkerRes = await fetch(`${BASE}/api/auth/demo`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ as: "worker" }) });
const demoWorkerCookie = (demoWorkerRes.headers.get("set-cookie") || "").split(";")[0];
const demoShifts = await (await call(demoWorkerCookie, "GET", "/api/shifts")).json().catch(() => ({}));
step("Demo: Mitarbeiter-Sicht mit gefülltem Stundenzettel", (demoShifts.shifts || []).length >= 1);
const demoLogout = await call(demoWorkerCookie, "POST", "/api/auth/logout");
step("Demo: Verlassen läuft (Cookie wird gelöscht)", demoLogout.status === 200);
const demoAgain = await fetch(`${BASE}/api/auth/demo`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
step("Demo: Erneutes Öffnen danach möglich (Login steht wieder)", demoAgain.status === 200);

/* 72) Gamification (Stefan 13:54 Uhr): Schicht-Stopp gutschreibt
   Coins serverseitig → Coin-Konto nachvollziehbar → Admin legt eine
   Prämie an → Mitarbeiter löst ein → Admin bestätigt die Einlösung. */
const gameShiftStart = await call(emp, "POST", "/api/shifts", { label: "Spiel-Test Objekt", geo: { lat: 48.137, lng: 11.575, accuracy: 12 } });
const gameShift = (await gameShiftStart.json().catch(() => ({}))).shift;
const gameStop = await call(emp, "PATCH", "/api/shifts", { id: gameShift?.id, action: "stop", geo: { lat: 48.137, lng: 11.575, accuracy: 12 } });
const gameStopData = await gameStop.json().catch(() => ({}));
step(
  "Spiel: Schicht-Stopp gibt für eine Mini-Schicht keine Coins (Punkte nur aus echten Ereignissen)",
  gameStop.status === 200 && (gameStopData.game?.coinsAwarded || 0) === 0,
  `+${gameStopData.game?.coinsAwarded || 0} Coins`,
);
const gameMe = await (await call(emp, "GET", "/api/game/me")).json().catch(() => ({}));
step(
  "Spiel: Coin-Konto + Level + Pokale sind abrufbar",
  typeof gameMe.balance === "number" && gameMe.balance >= 10 && Boolean(gameMe.level?.name) && Array.isArray(gameMe.trophies),
  `Saldo ${gameMe.balance}, Level ${gameMe.level?.name}`,
);
const rewardCreate = await call(adm, "POST", "/api/game/admin", { action: "reward-create", title: "E2E Test-Prämie", cost: 5 });
const rewardData = await rewardCreate.json().catch(() => ({}));
step("Spiel: Admin legt eine Prämie an", rewardCreate.status === 200 && Boolean(rewardData.reward?.id));
const redeemRes = await call(emp, "POST", "/api/game/redeem", { rewardId: rewardData.reward?.id });
const redeemData = await redeemRes.json().catch(() => ({}));
step("Spiel: Mitarbeiter löst die Prämie ein (Coins werden abgebucht)", redeemRes.status === 200 && Boolean(redeemData.redemption?.id));
const adminGame = await (await call(adm, "GET", "/api/game/admin")).json().catch(() => ({}));
const openRedemption = (adminGame.redemptions || []).find((r) => r.id === redeemData.redemption?.id);
step("Spiel: Admin sieht die offene Einlösung", Boolean(openRedemption) && openRedemption.status === "angefragt");
const decideGame = await call(adm, "POST", "/api/game/admin", { action: "decide", redemptionId: redeemData.redemption?.id, decision: "eingeloest" });
step("Spiel: Admin bestätigt die Einlösung", decideGame.status === 200);
const gameTeamOff = await (await call(emp, "GET", "/api/game/team")).json().catch(() => ({}));
step("Spiel: Keine Rangliste — das Team sieht nur Momente, keine Plätze", Array.isArray(gameTeamOff.team) && !JSON.stringify(gameTeamOff).includes("rank"));

/* 73) Verfügbarkeit v2 + Auto-Einteilung (Integrationsplan):
   Fenster setzen → Bedarf anlegen → Lauf → Vorschlag mit der
   Mitarbeiterin → bestätigen → Einsatz steht im Team-Kalender. */
const availPut = await call(emp, "PUT", "/api/availability", {
  weekly: { 0: [{ from: "06:00", to: "22:00" }], 1: [{ from: "06:00", to: "22:00" }], 2: [{ from: "06:00", to: "22:00" }], 3: [{ from: "06:00", to: "22:00" }], 4: [{ from: "06:00", to: "22:00" }], 5: [{ from: "06:00", to: "22:00" }], 6: [{ from: "06:00", to: "22:00" }] },
  undesiredWeekdays: [],
});
step("Einteilung: Verfügbarkeit v2 (Fenster je Tag) speichert", availPut.status === 200);
const assignDay = new Date(Date.now() + 9 * 24 * 3600 * 1000);
// Montags fällt das in den genehmigten Urlaub von oben, dann wird die Mitarbeiterin zu Recht nicht vorgeschlagen.
while (day(assignDay) >= absFrom && day(assignDay) <= absTo) assignDay.setDate(assignDay.getDate() + 1);
const assignDayStr = `${assignDay.getFullYear()}-${String(assignDay.getMonth() + 1).padStart(2, "0")}-${String(assignDay.getDate()).padStart(2, "0")}`;
const assignWeekday = (assignDay.getDay() + 6) % 7;
const demandRes = await call(adm, "POST", "/api/admin/demands", {
  siteName: "E2E Einteilungs-Objekt",
  weekdays: [assignWeekday],
  validFrom: assignDayStr,
  startTime: "09:00",
  endTime: "11:00",
  headcount: 1,
});
step("Einteilung: Bedarf angelegt", demandRes.status === 200 || demandRes.status === 201);
const runRes = await call(adm, "POST", "/api/admin/assignment-runs", { from: assignDayStr, to: assignDayStr });
const runData = await runRes.json().catch(() => ({}));
const proposal = (runData.run?.proposals || []).find((p) => p.date === assignDayStr && p.siteName === "E2E Einteilungs-Objekt");
step(
  "Einteilung: Lauf erzeugt einen Vorschlag mit Kandidaten",
  runRes.status === 200 && Boolean(proposal) && (proposal.candidates || []).length >= 1,
  `${(runData.run?.proposals || []).length} Vorschlag/Vorschläge`,
);
const topCandidate = proposal?.candidates?.[0];
const decideAssign = proposal && topCandidate
  ? await call(adm, "POST", "/api/admin/assignment-runs", { action: "decide", runId: runData.run.id, proposalId: proposal.id, decision: "bestaetigt", chosenEmail: topCandidate.email })
  : null;
step("Einteilung: Admin bestätigt den Vorschlag", Boolean(decideAssign) && decideAssign.status === 200);
const calCheck = await (await call(adm, "GET", `/api/admin/calendar?from=${assignDayStr}&to=${assignDayStr}`)).json().catch(() => ({}));
const calHit = (calCheck.members || []).some((m) => (m.entries || []).some((e) => e.date === assignDayStr && (e.label === "E2E Einteilungs-Objekt" || e.title === "E2E Einteilungs-Objekt")));
step("Einteilung: Bestätigter Einsatz steht im Team-Kalender", calHit);

// Gegenprobe: am genehmigten Urlaubstag darf die Mitarbeiterin nicht vorgeschlagen werden.
await call(adm, "POST", "/api/admin/demands", { siteName: "E2E Urlaubs-Objekt", weekdays: [0], validFrom: absFrom, validTo: absFrom, startTime: "09:00", endTime: "11:00", headcount: 1 });
const urlaubLauf = await (await call(adm, "POST", "/api/admin/assignment-runs", { from: absFrom, to: absFrom })).json().catch(() => ({}));
const urlaubVorschlag = (urlaubLauf.run?.proposals || []).find((p) => p.siteName === "E2E Urlaubs-Objekt");
step(
  "Einteilung: Wer im Urlaub ist, wird nicht vorgeschlagen",
  Boolean(urlaubVorschlag) && !(urlaubVorschlag.candidates || []).some((c) => c.email.toLowerCase() === EMP.email.toLowerCase()),
);

/* 74) Vertrags-Soll + Monats-Lock (Integrationsplan Phase 5):
   Soll setzen → Monat abschließen → Nachtrag im Lock wird mit 409
   abgelehnt → Monat wieder öffnen. */
const lockMonth = assignDayStr.slice(0, 7);
const termsRes = await call(adm, "PUT", "/api/admin/terms", {
  email: EMP.email,
  validFrom: `${lockMonth}-01`,
  weeklyTarget: { 0: 480, 1: 480, 2: 480, 3: 480, 4: 480 },
  vacationDays: 30,
});
step("Monatsabschluss: Vertrags-Soll gespeichert", termsRes.status === 200);
const lockRes = await call(adm, "POST", "/api/admin/month-lock", { month: lockMonth });
step("Monatsabschluss: Monat lässt sich abschließen", lockRes.status === 200 && Boolean(lockRes && (await lockRes.clone().json().catch(() => ({}))).lock));
const corrLocked = await call(emp, "POST", "/api/corrections", {
  date: `${lockMonth}-15`,
  startTime: "08:00",
  endTime: "10:00",
  note: "E2E Nachtrag im gesperrten Monat",
});
step("Monatsabschluss: Nachtrag im abgeschlossenen Monat wird abgelehnt (409)", corrLocked.status === 409);
const reopenRes = await call(adm, "POST", "/api/admin/month-lock", { action: "reopen", month: lockMonth, reason: "E2E" });
step("Monatsabschluss: Monat lässt sich wieder öffnen", reopenRes.status === 200);

/* 75) Konten, Rollen und Rechte (Prüfung 22.12.2026). Zwei getrennte Firmen A und B, je mit Inhaberin und
   Mitarbeiterin; in A dazu ein Admin und ein Auftraggeber. Alles läuft über die echte API:
   a) Aufbau und Rollen  b) Mitarbeiterin ruft Leitungs-Funktionen direkt auf  c) Auftraggeber bleibt bei
   seinen Objekten  d) Firma B kommt mit fremden IDs und Adressen nicht an Firma A  e) Einladungen: abgelaufen,
   widerrufen, doppelt, falsches Konto, schon Mitglied  f) Rollenwechsel, Entfernen und Inhaberwechsel gelten
   sofort  g) mehrere Arbeitgeber  h) Konto löschen  i) Tarif und Zählung. Der Abschnitt legt alles selbst an. */
{
  const mk = (n, extra = {}) => ({ name: `K75 ${n}`, email: `k75-${n.toLowerCase()}-${stamp}@test.local`, ...extra });
  const keep = (res, old) => (res.headers.get("set-cookie") || "").split(";")[0] || old;
  const js = (res) => res.json().catch(() => ({}));
  const enc = encodeURIComponent;
  const file = process.env.E2E_DATA_DIR ? await import("node:fs") : null;
  const stored = (path) => { try { return JSON.parse(file.readFileSync(`${process.env.E2E_DATA_DIR}/${path}`, "utf8")); } catch { return null; } };
  const mcp = (token) => fetch(`${BASE}/api/mcp`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) });
  const month = day(today).slice(0, 7);
  const morgen = day(new Date(today.getTime() + 864e5));
  const NAME_A = "K75 Geheimfirma A", NAME_B = "K75 Firma B";
  const U = { OA: mk("OA"), WA: mk("WA", { source: { referrer: "https://beispiel.test/", landing: "/preise", utm_source: "k75" } }), CA: mk("CA"), AA: mk("AA"), OB: mk("OB"), WB: mk("WB"), X: mk("X") };
  const c = {};

  /* a) Aufbau: Registrierung, Firma, Rollen */
  let regOk = true;
  for (const k of Object.keys(U)) { const r = await register(U[k]); c[k] = r.cookie; if (r.status !== 200) regOk = false; }
  step("Konten: sieben Konten registriert", regOk);
  const kA = (await js(await call(c.OA, "POST", "/api/company", { action: "create", name: NAME_A }))).company;
  const kB = (await js(await call(c.OB, "POST", "/api/company", { action: "create", name: NAME_B }))).company;
  const ownA = await js(await call(c.OA, "GET", "/api/company"));
  step("Konten: wer eine Firma anlegt, ist ihre Inhaberin", Boolean(kA?.id && kB?.id) && kA.id !== kB.id && ownA.isOwner === true && ownA.company?.ownerEmail === U.OA.email);
  if (file) for (const id of [kA?.id, kB?.id]) { const f = `${process.env.E2E_DATA_DIR}/tmax/companies/${id}.json`; try { const j = JSON.parse(file.readFileSync(f, "utf8")); j.tarif = "ultra"; file.writeFileSync(f, JSON.stringify(j)); } catch {} }
  { const r = await call(c.WA, "POST", "/api/company", { action: "join", code: kA?.inviteCode }); c.WA = keep(r, c.WA); }
  { const r = await call(c.WB, "POST", "/api/company", { action: "join", code: kB?.inviteCode }); c.WB = keep(r, c.WB); }
  const kClientLink = await js(await call(c.OA, "POST", "/api/company", { action: "invite.link", role: "client" }));
  { const r = await call(c.CA, "POST", `/api/invite/${kClientLink.token}`); c.CA = keep(r, c.CA); }
  const kAdminInv = await js(await call(c.OA, "POST", "/api/company", { action: "invite", email: U.AA.email, role: "admin" }));
  { const r = await call(c.AA, "POST", `/api/invite/${kAdminInv.token}`); c.AA = keep(r, c.AA); }
  const roleOf = async (ck) => { const d = await js(await call(ck, "GET", "/api/company")); return `${d.company?.id === kA?.id ? "A" : d.company?.id === kB?.id ? "B" : "-"}:${d.isOwner ? "inhaber" : d.myMemberRole}`; };
  const roles = {}; for (const k of Object.keys(U)) roles[k] = await roleOf(c[k]);
  step("Konten: jede Person steht in der richtigen Firma mit der richtigen Rolle", roles.OA === "A:inhaber" && roles.WA === "A:worker" && roles.CA === "A:client" && roles.AA === "A:admin" && roles.OB === "B:inhaber" && roles.WB === "B:worker" && roles.X.startsWith("-"), JSON.stringify(roles));
  // Die Geräte-Sitzung überlebt den Beitritt (vorher verlor das neue Cookie die Sitzungs-Kennung).
  const sessWA = await js(await call(c.WA, "GET", "/api/auth/sessions"));
  const sessCA = await js(await call(c.CA, "GET", "/api/auth/sessions"));
  step("Konten: nach dem Beitritt bleibt die Geräte-Sitzung dieselbe (einzeln abmeldbar)", sessWA.hasLegacySession === false && sessCA.hasLegacySession === false && (sessWA.sessions || []).some((s) => s.current));

  // Daten in Firma A: zwei Objekte (eins gehört dem Auftraggeber CA, eins einem anderen Kunden), Schicht, Aufgabe, Chat, Ansage …
  await call(c.OA, "POST", "/api/company", { action: "site.add", name: "K75 Geheimobjekt", lat: 48.137, lng: 11.575, radiusM: 300 });
  await call(c.OA, "POST", "/api/company", { action: "site.add", name: "K75 Geheim Zweitkunde", lat: 48.14, lng: 11.58, radiusM: 300, street: "Geheimweg 7", zip: "80331", city: "München" });
  await call(c.OB, "POST", "/api/company", { action: "site.add", name: "K75 Objekt B", lat: 48.2, lng: 11.6, radiusM: 300 });
  const sitesA = (await js(await call(c.OA, "GET", "/api/company"))).company?.sites || [];
  const siteA = sitesA.find((s) => s.name === "K75 Geheimobjekt"), siteA2 = sitesA.find((s) => s.name === "K75 Geheim Zweitkunde");
  await call(c.OA, "POST", "/api/company", { action: "site.client", siteId: siteA?.id, clientEmail: U.CA.email });
  const kShift = (await js(await call(c.WA, "POST", "/api/shifts", { label: "K75 Geheimobjekt", geo: { lat: 48.137, lng: 11.575, accuracy: 18 } }))).shift;
  const kTask = (await js(await call(c.OA, "POST", "/api/tasks", { title: "K75 Geheimaufgabe", forEmail: U.WA.email, date: day(today), areas: [{ label: "Klo" }] }))).task;
  await call(c.OA, "POST", "/api/admin/assign", { kind: "schedule", forEmail: U.WA.email, dates: [day(today)], startTime: "08:00", endTime: "16:00", title: "K75 Geheimeinsatz", label: "K75 Geheimobjekt" });
  await call(c.WA, "POST", "/api/chat", { toEmail: U.OA.email, body: "K75 Geheim Direktnachricht" });
  const kRoomMsg = (await js(await call(c.WA, "POST", "/api/chat", { toEmail: "room:team", body: "K75 Geheim Teamnachricht" }))).message;
  const kAnn = (await js(await call(c.OA, "POST", "/api/chat", { broadcast: true, body: "K75 Geheim Ansage" }))).announcementId;
  const kDoc = (await js(await call(c.OA, "POST", "/api/documents", { title: "K75 Geheimdokument", fileName: "a.pdf", file: "data:application/pdf;base64,JVBERi0xLjQKJSVFT0YK", visibility: "team" }))).document;
  const kAbs = (await js(await call(c.WA, "POST", "/api/absences", { kind: "urlaub", from: day(new Date(today.getTime() + 40 * 864e5)), to: day(new Date(today.getTime() + 41 * 864e5)), note: "K75 Geheimurlaub" }))).absence;
  const kMat = (await js(await call(c.WA, "POST", "/api/materials", { siteName: "K75 Geheimobjekt", items: [{ label: "K75 Geheimreiniger", qty: "5" }] }))).order;
  const kDev = (await js(await call(c.OA, "POST", "/api/devices", { name: "K75 Geheimsauger", kind: "Staubsauger", siteId: siteA2?.id }))).device;
  const kInc = (await js(await call(c.WA, "POST", "/api/incidents", { kind: "unfall", siteName: "K75 Geheimobjekt", description: "K75 Geheimunfall", severity: "leicht" }))).incident;
  const kEntry = (await js(await call(c.WA, "POST", "/api/schedule", { date: morgen, startTime: "17:00", endTime: "18:00", title: "K75 Geheim Eigenplan", label: "K75 Geheimobjekt" }))).entry;
  const kTokWA = (await js(await call(c.WA, "POST", "/api/connectors", { action: "token.create", label: "K75" }))).token;
  // Eine zweite Mitarbeiterin als Ziel der Angriffe und eine offene Einladung.
  const W2 = mk("W2"); let w2 = (await register(W2)).cookie;
  { const r = await call(w2, "POST", "/api/company", { action: "join", code: kA?.inviteCode }); w2 = keep(r, w2); }
  const offen = (await js(await call(c.OA, "POST", "/api/company", { action: "invite", email: mk("offen").email }))).token;
  step("Konten: Testdaten in Firma A liegen an", Boolean(siteA?.id && siteA2?.id && kShift?.id && kTask?.id && kRoomMsg?.id && kAnn && kDoc?.id && kAbs?.id && kMat?.id && kDev?.id && kInc?.id && kEntry?.id && kTokWA && offen));

  // Stand der Firma A, wie ihn die Inhaberin sieht: daran wird nach jedem Angriff gemessen.
  const standA = async () => {
    const ck = c.OA;
    const co = await js(await call(ck, "GET", "/api/company"));
    const tasks = await js(await call(ck, "GET", "/api/tasks"));
    const abs = await js(await call(ck, "GET", "/api/absences"));
    const dev = await js(await call(ck, "GET", "/api/devices"));
    const mat = await js(await call(ck, "GET", "/api/materials"));
    const doc = await js(await call(ck, "GET", "/api/documents"));
    const chat = await js(await call(ck, "GET", "/api/chat?with=room:team"));
    const live = await js(await call(ck, "GET", "/api/admin/live"));
    const times = await js(await call(ck, "GET", "/api/admin/times"));
    const plan = await js(await call(ck, "GET", `/api/admin/calendar?from=${day(today)}&to=${morgen}`));
    const ann = await js(await call(ck, "GET", "/api/chat/ansagen"));
    return JSON.stringify({
      name: co.company?.name, owner: co.company?.ownerEmail, tarif: co.company?.tarif, gekuendigt: Boolean(co.company?.cancelledAt),
      sites: (co.company?.sites || []).map((s) => `${s.name}|${s.lat}|${s.clientEmail || ""}`).sort(),
      members: (co.members || []).map((m) => `${m.email}|${m.memberRole}`).sort(),
      invites: (co.invites || []).map((i) => `${i.token}|${i.status}`).sort(),
      tasks: (tasks.tasks || []).map((t) => `${t.id}|${t.title}|${t.forEmail}|${(t.areas || []).filter((a) => a.done).length}`).sort(),
      abs: (abs.absences || []).map((a) => `${a.id}|${a.status}`).sort(),
      dev: (dev.devices || []).map((d) => `${d.id}|${d.name}`).sort(),
      mat: (mat.orders || []).map((o) => `${o.id}|${o.status}`).sort(),
      doc: (doc.documents || []).map((d) => `${d.id}|${d.title}`).sort(),
      chat: (chat.messages || []).map((m) => `${m.fromEmail}|${m.body}`),
      live: (live.live || []).map((s) => `${s.email}|${s.status}|${s.startAt}|${s.label}`).sort(),
      times: (times.times || []).map((s) => `${s.id}|${s.status}|${s.endAt || ""}`).sort(),
      plan: (plan.members || []).flatMap((m) => (m.entries || []).map((e) => `${m.email}|${e.id}|${e.date}|${e.title}`)).sort(),
      ann: (ann.items || []).map((a) => `${a.id}|${a.body}|${(a.read || []).length}`).sort(),
    });
  };
  const vorher = await standA();
  step("Konten: Stand der Firma A lässt sich lesen (Maß für alle Angriffe)", vorher.includes("K75 Geheimaufgabe") && vorher.includes("K75 Geheim Teamnachricht") && vorher.includes(`${U.WA.email}|running`) && vorher.includes("K75 Geheimeinsatz") && vorher.includes("K75 Geheim Ansage") && vorher.includes(offen || "?"));

  /* b) Mitarbeiterin ruft Leitungs-Funktionen direkt auf (ein ausgeblendeter Knopf schützt nichts) */
  const leadGets = ["admin/assignment-runs", "admin/audit", "admin/availability-overview", `admin/calendar?from=${month}-01&to=${month}-28`, "admin/compliance", "admin/corrections", "admin/cover", "admin/demands", "admin/deviations", "admin/expenses", "admin/import", "admin/invitations", "admin/live", "admin/money", "admin/month-lock", "admin/overview", "admin/payroll", "admin/payroll/export", "admin/payroll/settings", "admin/planning-settings", "admin/plans", "admin/protocol", "admin/protocol/feed", "admin/report", "admin/reports", "admin/system", "admin/tax-export", "admin/templates", "admin/terms", `admin/terms?email=${enc(U.OA.email)}`, "admin/times", `admin/times?email=${enc(U.OA.email)}`, `admin/members/${enc(U.OA.email)}/availability`, "company/tarif", "game/admin", "ai/usage", "autopilot", "leads", "objects", "sites/fresh", "services", `availability?email=${enc(U.OA.email)}`, `export?format=csv&who=${enc(U.OA.email)}`];
  for (const who of ["WA", "CA"]) {
    const open = [];
    for (const p of leadGets) { const r = await call(c[who], "GET", `/api/${p}`); if (r.status < 400) open.push(`${r.status} ${p}`); }
    // KI-Meldungen gibt es für alle, aber nur die der eigenen KI.
    const act = await (await call(c[who], "GET", "/api/connectors/activity")).json().catch(() => ({}));
    step(`Rechte: ${who === "WA" ? "Mitarbeiterin" : "Auftraggeber"} sieht nur Meldungen der eigenen KI`, (act.items || []).every((i) => i.actorEmail === U[who].email) && (act.connections || []).every((x) => x.mine));
    step(`Rechte: ${who === "WA" ? "Mitarbeiterin" : "Auftraggeber"} bekommt keinen der ${leadGets.length} Leitungs-Abrufe`, open.length === 0, open.join(", "));
  }
  // Lohn, Verträge, Einladungen: die Mitarbeiterin sieht nur das Eigene.
  const wagesWA = await js(await call(c.WA, "GET", "/api/wages?scope=all"));
  step("Rechte: Mitarbeiterin sieht bei Löhnen nur sich selbst", (wagesWA.lines || []).length > 0 && (wagesWA.lines || []).every((l) => l.email === U.WA.email));
  const employWA = await js(await call(c.WA, "GET", "/api/employment"));
  step("Rechte: Mitarbeiterin sieht bei Verträgen nur den eigenen", employWA.role === "member" && !employWA.people);
  const compWA = await js(await call(c.WA, "GET", "/api/company"));
  step("Rechte: Mitarbeiterin sieht weder Einladungs-Code noch Links noch Kunden-Adressen", compWA.company?.inviteCode === "" && (compWA.invites || []).length === 0 && (compWA.clientEmails || []).length === 0 && !(compWA.company?.sites || []).some((s) => s.clientEmail));
  const srcLead = ((await js(await call(c.OA, "GET", "/api/company"))).members || []).find((m) => m.email === U.WA.email)?.source;
  step("Rechte: woher ein Mitglied kam, sieht nur die Leitung", srcLead?.utm_source === "k75" && (compWA.members || []).length > 2 && !(compWA.members || []).some((m) => m.source !== undefined));

  const leadWrites = (ziel) => [
    ["POST", "company", { action: "member.role", email: ziel, memberRole: "client" }], ["POST", "company", { action: "member.remove", email: ziel }],
    ["POST", "company", { action: "invite", email: mk("n1").email, role: "admin" }], ["POST", "company", { action: "invite", email: mk("n2").email }], ["POST", "company", { action: "invite.link", role: "worker" }],
    ["POST", "company", { action: "invite.revoke", token: offen }], ["POST", "company", { action: "invite.resend", token: offen }], ["POST", "company", { action: "update", name: "GEKAPERT" }], ["POST", "company", { action: "cancel" }],
    ["POST", "company", { action: "site.add", name: "GEKAPERT", lat: 1, lng: 1 }], ["POST", "company", { action: "site.update", siteId: siteA?.id, name: "GEKAPERT", lat: 1, lng: 1 }], ["POST", "company", { action: "site.remove", siteId: siteA?.id }], ["POST", "company", { action: "site.client", siteId: siteA?.id, clientEmail: "" }],
    ["POST", "company/transfer", { email: ziel, confirmName: NAME_A }], ["PATCH", "company/tarif", { tarif: "free" }], ["POST", "billing/portal", {}],
    ["POST", "admin/members", { name: "GEKAPERT", email: mk("n3").email }], ["PATCH", "admin/members", { action: "resetAccess", email: ziel }],
    ["POST", "admin/assign", { kind: "schedule", forEmail: ziel, dates: [morgen], startTime: "08:00", endTime: "09:00", title: "GEKAPERT" }],
    ["PATCH", "tasks", { id: kTask?.id, action: "delete" }], ["PATCH", "admin/times", { decision: "freigegeben", ids: [kShift?.id] }],
    ["POST", "admin/times", { shiftId: kShift?.id, startAt: new Date(Date.now() - 36e5).toISOString(), endAt: new Date().toISOString(), reason: "GEKAPERT" }],
    ["PATCH", "absences", { action: "decide", id: kAbs?.id, decision: "genehmigt" }], ["PATCH", "absences", { action: "vacationDays", email: ziel, days: 99 }],
    ["PATCH", "materials", { action: "status", id: kMat?.id, status: "bestellt" }], ["PATCH", "devices", { id: kDev?.id, name: "GEKAPERT" }], ["POST", "devices", { name: "GEKAPERT", kind: "Sonstiges" }], ["PATCH", "incidents", { id: kInc?.id, status: "abgeschlossen" }],
    ["POST", "chat", { broadcast: true, body: "GEKAPERT" }], ["POST", "documents", { title: "GEKAPERT", fileName: "a.pdf", file: "data:application/pdf;base64,JVBERi0xLjQKJSVFT0YK", visibility: "team" }], ["PATCH", "documents", { id: kDoc?.id, action: "delete" }],
    ["PUT", "admin/terms", { email: ziel, vacationDays: 99 }], ["POST", "employment", { action: "offer", email: ziel, hourlyRate: 99, kind: "Minijob" }], ["POST", "employment", { email: ziel, hourlyRate: 99, kind: "Minijob", mode: "paper" }],
    ["PUT", "admin/payroll/settings", { profiles: [{ email: ziel, hourlyRate: 99 }], settings: { nightPct: 99 } }], ["POST", "admin/reassign", { entryId: kEntry?.id, fromEmail: U.WA.email, toEmail: ziel }],
    ["POST", "game/admin", { action: "grant", email: ziel, coins: 999, reason: "x" }], ["POST", "admin/month-lock", { month }], ["POST", "agreements", { action: "create", to: ziel, title: "GEKAPERT", text: "x" }],
    ["POST", "keys", { action: "create", siteName: "K75 Geheimobjekt", label: "GEKAPERT" }], ["POST", "objects", { action: "contract", siteId: siteA?.id, hourlyRate: 1 }], ["POST", "sites", { name: "K75 Geheimobjekt", color: "#000000" }],
    ["POST", "admin/plans", { siteName: "K75 Geheimobjekt", title: "GEKAPERT", weekdays: [0], startTime: "08:00", endTime: "09:00", assignees: [ziel] }], ["POST", "admin/templates", { name: "GEKAPERT", startTime: "08:00", endTime: "09:00" }],
    ["PUT", "automations", { shiftReminder: false }], ["PUT", "admin/planning-settings", { restHours: 1 }], ["POST", "admin/import", { rows: [] }],
  ];
  for (const who of ["WA", "CA"]) {
    const durch = [];
    for (const [m, p, b] of leadWrites(W2.email)) { const r = await call(c[who], m, `/api/${p}`, b); if (r.status < 400) durch.push(`${r.status} ${m} ${p} ${b.action || ""}`); }
    step(`Rechte: ${who === "WA" ? "Mitarbeiterin" : "Auftraggeber"} kommt mit keiner von ${leadWrites("x").length} Leitungs-Aktionen durch`, durch.length === 0, durch.join(", "));
  }
  // Sich selbst befördern: über die Rollen-Aktion, über das Profil und über eine selbst gebaute Einladung.
  const selfRole = await call(c.WA, "POST", "/api/company", { action: "member.role", email: U.WA.email, memberRole: "admin" });
  await call(c.WA, "PATCH", "/api/profile", { name: U.WA.name, role: "lead", memberRole: "admin", companyId: kB?.id, startDate: "2020-01-01", weeklyHours: 1 });
  const selfInvite = await call(c.WA, "POST", "/api/company", { action: "invite", email: U.WA.email, role: "admin" });
  const waNow = await js(await call(c.WA, "GET", "/api/company"));
  step("Rechte: Mitarbeiterin kann sich nicht selbst zur Leitung machen (Rolle, Profil, Einladung)", selfRole.status === 403 && selfInvite.status === 403 && waNow.myMemberRole === "worker" && waNow.isOwner === false && waNow.company?.id === kA?.id && (await call(c.WA, "GET", "/api/admin/times")).status === 403);
  const foreignTask = await js(await call(c.WA, "POST", "/api/tasks", { title: "K75 für andere", forEmail: W2.email, date: morgen, areas: [{ label: "x" }] }));
  step("Rechte: Mitarbeiterin legt Aufgaben nur für sich selbst an", foreignTask.task?.forEmail === U.WA.email);
  await call(c.WA, "PATCH", "/api/tasks", { id: foreignTask.task?.id, action: "delete" });
  const nachIntern = await standA();
  step("Rechte: Firma A ist nach allen Versuchen von innen unverändert", nachIntern === vorher, nachIntern === vorher ? "" : "Stand weicht ab");

  /* c) Auftraggeber (Kunde): eigene Objekte und Kontrollen, nichts vom Team */
  const compCA = await js(await call(c.CA, "GET", "/api/company"));
  step("Kunde: sieht nur das eigene Objekt, nicht die Objekte anderer Kunden", (compCA.company?.sites || []).length === 1 && compCA.company.sites[0].name === "K75 Geheimobjekt" && !JSON.stringify(compCA).includes("Zweitkunde") && !JSON.stringify(compCA).includes("Geheimweg"));
  step("Kunde: sieht vom Team nur die Inhaberin als Kontakt", (compCA.members || []).map((m) => m.email).sort().join() === [U.CA.email, U.OA.email].sort().join() && compCA.company?.inviteCode === "");
  const sitesCA = await js(await call(c.CA, "GET", "/api/sites"));
  step("Kunde: Objekt-Liste zeigt nur das eigene", (sitesCA.sites || []).length === 1 && sitesCA.sites[0].name === "K75 Geheimobjekt");
  const docsCA = await (await call(c.CA, "GET", "/api/documents")).text();
  const devCA = await js(await call(c.CA, "GET", "/api/devices"));
  step("Kunde: Dokumente und Geräte verraten keine fremden Objekte", !docsCA.includes("Zweitkunde") && !docsCA.includes("K75 Geheimdokument") && !JSON.stringify(devCA).includes("Zweitkunde") && (devCA.devices || []).length === 0);
  const chatListCA = await (await call(c.CA, "GET", "/api/chat")).text();
  const chatRoomCA = await (await call(c.CA, "GET", "/api/chat?with=room:team")).text();
  const chatDmCA = await (await call(c.CA, "GET", `/api/chat?with=${enc(U.OA.email)}`)).text();
  step("Kunde: liest den Team-Chat nicht mit", !chatRoomCA.includes("K75 Geheim Teamnachricht") && !chatListCA.includes(U.WA.email) && !chatDmCA.includes("K75 Geheim Direktnachricht") && !chatDmCA.includes("K75 Geheim Teamnachricht") && !chatDmCA.includes("K75 Geheim Ansage"));
  const chatPostRoom = await call(c.CA, "POST", "/api/chat", { toEmail: "room:team", body: "Kunde im Teamchat" });
  const chatPostDm = await call(c.CA, "POST", "/api/chat", { toEmail: U.WA.email, body: "Kunde an Mitarbeiterin" });
  const annCA = await js(await call(c.CA, "GET", "/api/chat/ansagen"));
  step("Kunde: schreibt nicht in den Team-Chat und an keine Mitarbeiterin", chatPostRoom.status >= 400 && chatPostDm.status >= 400 && (annCA.items || []).length === 0);
  const cardWA = await call(c.CA, "GET", `/api/profile/card?email=${enc(U.WA.email)}`);
  const cardOA = await js(await call(c.CA, "GET", `/api/profile/card?email=${enc(U.OA.email)}`));
  const cardSelf = await call(c.CA, "GET", "/api/profile/card");
  step("Kunde: keine Profilkarten der Mitarbeiter, bei der Inhaberin keine Arbeitszahlen", cardWA.status === 404 && cardSelf.status === 200 && cardOA.card?.name === U.OA.name && cardOA.card?.shifts === 0);
  const clientWrites = [
    ["POST", "shifts", { label: "K75 Geheimobjekt", geo: { lat: 48.137, lng: 11.575, accuracy: 10 } }], ["POST", "schedule", { date: morgen, startTime: "08:00", endTime: "09:00", title: "Kunde plant" }],
    ["POST", "absences", { kind: "urlaub", from: "2027-02-01", to: "2027-02-02" }], ["POST", "materials", { siteName: "K75 Geheimobjekt", items: [{ label: "x", qty: "1" }] }],
    ["POST", "incidents", { kind: "unfall", description: "Kunde meldet" }], ["POST", "tasks", { title: "Kunde legt an", date: morgen, areas: [{ label: "x" }] }],
    ["POST", "swaps", { action: "offer", entryId: kEntry?.id }], ["PUT", "availability", { weekly: {} }], ["POST", "corrections", { date: day(today), startTime: "08:00", endTime: "09:00", reason: "x" }],
    ["POST", "forms", { action: "submit", templateId: "x", values: {} }],
  ];
  const clientDurch = [];
  for (const [m, p, b] of clientWrites) { const r = await call(c.CA, m, `/api/${p}`, b); if (r.status !== 403) clientDurch.push(`${r.status} ${m} ${p}`); }
  step(`Kunde: keine Schicht, kein Plan, kein Antrag (${clientWrites.length} Team-Aktionen gesperrt)`, clientDurch.length === 0, clientDurch.join(", "));
  const inspOwn = await call(c.CA, "POST", "/api/inspections", { site: "K75 Geheimobjekt", areas: [{ label: "Büros", done: true }] });
  const inspOther = await call(c.CA, "POST", "/api/inspections", { site: "K75 Geheim Zweitkunde", areas: [{ label: "Büros", done: true }] });
  step("Kunde: Kontrolle am eigenen Objekt geht, am Objekt eines anderen Kunden nicht", inspOwn.status === 201 && inspOther.status === 403);
  // Die Mitarbeiterin behält alles, was zum Team gehört.
  const chatWA = await (await call(c.WA, "GET", "/api/chat?with=room:team")).text();
  step("Kunde: für die Mitarbeiterin ändert sich nichts (Team-Chat, alle Objekte)", chatWA.includes("K75 Geheim Teamnachricht") && !chatWA.includes("Kunde im Teamchat") && (compWA.company?.sites || []).length === 2);

  /* d) Zwei Firmen: B kommt mit den IDs und Adressen von A nicht an deren Daten */
  const fremdGets = [
    `admin/terms?email=${enc(U.WA.email)}`, `admin/times?email=${enc(U.WA.email)}`, `admin/times?from=${month}-01&to=${month}-28`, `admin/invitations?email=${enc(U.WA.email)}`, `admin/members/${enc(U.WA.email)}/availability`,
    `availability?email=${enc(U.WA.email)}`, `chat?with=${enc(U.WA.email)}`, "chat?with=room:team", `chat?with=room:${siteA?.id}`, "chat/ansagen", `chat/file?id=${kRoomMsg?.id}`,
    `profile/card?email=${enc(U.WA.email)}`, `profile/card?email=${enc(U.OA.email)}`, `schedule/detail?email=${enc(U.WA.email)}&id=${kEntry?.id}`, `schedule/detail?email=${enc(U.WA.email)}&shiftId=${kShift?.id}`,
    `timesheet?email=${enc(U.WA.email)}`, `timesheet?shift=${kShift?.id}`, `wages/pdf?email=${enc(U.WA.email)}&month=${month}`, `wages?scope=all&month=${month}`,
    `export?format=csv&who=${enc(U.WA.email)}`, `export/pdf?kind=object&name=${enc("K75 Geheimobjekt")}`, `objects?id=${siteA?.id}`, "objects", `onsite?site=${enc("K75 Geheimobjekt")}`, `rooms?site=${enc("K75 Geheimobjekt")}`, `handover?site=${enc("K75 Geheimobjekt")}`,
    `incidents?id=${kInc?.id}`, `incidents/report?id=${kInc?.id}`, `documents/file?id=${kDoc?.id}`, "documents", "devices", `shifts/report?id=${kShift?.id}`, `market?email=${enc(U.WA.email)}`, "live?who=1", "admin/live", "admin/overview",
    "admin/protocol", `admin/protocol/feed?person=${enc(U.WA.email)}`, "admin/audit", `admin/calendar?from=${month}-01&to=${month}-28`, `admin/payroll?month=${month}`, `admin/cover?absenceId=${kAbs?.id}`, `admin/demands?id=${siteA?.id}`,
    "absences", "tasks", "notes", "materials", "sites", "company", "employers", "inspections", "projects/today", "game/team", "notifications", "keys", "employment", "swaps", "location-consent", "forms",
  ];
  const geheim = new RegExp(["K75 Geheim", "Geheimweg", U.OA.email, U.WA.email, U.CA.email, U.AA.email, U.OA.name, U.WA.name, kA?.id].map((s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"));
  for (const who of ["OB", "WB", "X"]) {
    const lecks = [];
    for (const p of fremdGets) { const t = await (await call(c[who], "GET", `/api/${p}`)).text(); const m = geheim.exec(t); if (m) lecks.push(`${p.split("?")[0]}: ${m[0]}`); }
    step(`Trennung: ${who === "OB" ? "Leitung von Firma B" : who === "WB" ? "Mitarbeiterin von Firma B" : "Konto ohne Firma"} liest nichts von Firma A (${fremdGets.length} Abrufe mit fremden IDs)`, lecks.length === 0, lecks.slice(0, 5).join(", "));
  }
  const fileOB = await call(c.OB, "GET", kDoc?.fileUrl || "/api/files/x");
  const fileAnon = await call(null, "GET", kDoc?.fileUrl || "/api/files/x");
  const fileWA = await call(c.WA, "GET", kDoc?.fileUrl || "/api/files/x");
  step("Trennung: Datei von Firma A gibt es nur für deren Team (fremde Leitung 403, ohne Anmeldung 401)", Boolean(kDoc?.fileUrl) && fileOB.status === 403 && fileAnon.status === 401 && fileWA.status === 200);
  const fremdWrites = [
    ["POST", "admin/assign", { kind: "schedule", forEmail: U.WA.email, dates: [morgen], startTime: "08:00", endTime: "09:00", title: "FREMD" }], ["POST", "tasks", { title: "FREMD", forEmail: U.WA.email, date: morgen, areas: [{ label: "x" }] }],
    ["PATCH", "tasks", { id: kTask?.id, action: "delete" }], ["PATCH", "tasks", { id: kTask?.id, title: "FREMD" }], ["PATCH", "tasks", { id: kTask?.id, action: "area", areaId: kTask?.areas?.[0]?.id, done: true }],
    ["POST", "company", { action: "member.remove", email: U.WA.email }], ["POST", "company", { action: "member.role", email: U.WA.email, memberRole: "client" }],
    ["POST", "company", { action: "site.update", siteId: siteA?.id, name: "FREMD", lat: 1, lng: 1 }], ["POST", "company", { action: "site.remove", siteId: siteA?.id }], ["POST", "company", { action: "site.client", siteId: siteA?.id, clientEmail: "" }],
    ["POST", "company", { action: "invite.revoke", token: offen }], ["POST", "company", { action: "invite.resend", token: offen }], ["POST", "company/transfer", { email: U.WA.email, confirmName: NAME_A }], ["POST", "company/transfer", { email: U.WA.email, confirmName: NAME_B }],
    ["PATCH", "admin/times", { decision: "freigegeben", ids: [kShift?.id] }], ["POST", "admin/times", { shiftId: kShift?.id, startAt: new Date(Date.now() - 36e5).toISOString(), endAt: new Date().toISOString(), reason: "FREMD" }],
    ["PATCH", "absences", { action: "decide", id: kAbs?.id, decision: "abgelehnt" }], ["PATCH", "absences", { action: "cancel", id: kAbs?.id }], ["PATCH", "absences", { action: "vacationDays", email: U.WA.email, days: 1 }],
    ["PATCH", "materials", { action: "status", id: kMat?.id, status: "bestellt" }], ["PATCH", "devices", { id: kDev?.id, name: "FREMD" }], ["PATCH", "devices", { id: kDev?.id, action: "delete" }], ["PATCH", "incidents", { id: kInc?.id, status: "abgeschlossen", adminNote: "FREMD" }],
    ["POST", "chat", { toEmail: U.WA.email, body: "FREMD" }], ["POST", "chat", { toEmail: `room:${siteA?.id}`, body: "FREMD" }], ["POST", "chat/ansagen", { id: kAnn }], ["POST", "chat", { toEmail: U.OA.email, body: "FREMD", replyTo: kRoomMsg?.id }],
    ["PATCH", "schedule", { id: kEntry?.id, title: "FREMD" }], ["PATCH", "schedule", { id: kEntry?.id, action: "delete" }], ["POST", "swaps", { action: "accept", entryId: kEntry?.id, ownerEmail: U.WA.email }],
    ["PATCH", "shifts", { id: kShift?.id, action: "stop" }], ["PATCH", "shifts", { id: kShift?.id, action: "note", note: "FREMD" }], ["PATCH", "documents", { id: kDoc?.id, action: "delete" }],
    ["PATCH", "admin/members", { action: "resetAccess", email: U.WA.email }], ["POST", "admin/members", { name: "FREMD", email: U.WA.email }], ["PUT", "admin/terms", { email: U.WA.email, vacationDays: 1 }],
    ["POST", "employment", { email: U.WA.email, hourlyRate: 1, kind: "Minijob", mode: "paper" }], ["PUT", "admin/payroll/settings", { profiles: [{ email: U.WA.email, hourlyRate: 1 }] }],
    ["POST", "admin/reassign", { entryId: kEntry?.id, fromEmail: U.WA.email, toEmail: U.WB.email }], ["POST", "admin/cover", { absenceId: kAbs?.id, entryId: kEntry?.id, toEmail: U.WB.email }],
    ["POST", "game/admin", { action: "grant", email: U.WA.email, coins: 999, reason: "FREMD" }], ["POST", "agreements", { action: "create", to: U.WA.email, title: "FREMD", text: "FREMD" }],
    ["POST", "objects", { action: "contract", siteId: siteA?.id, hourlyRate: 1 }], ["POST", "objects", { action: "assign", siteId: siteA?.id, email: U.WB.email }], ["POST", "location-consent", { action: "request", email: U.WA.email }],
    ["POST", "employers", { id: kA?.id }],
  ];
  for (const who of ["OB", "WB", "X"]) for (const [m, p, b] of fremdWrites) await call(c[who], m, `/api/${p}`, b);
  const nachFremd = await standA();
  step(`Trennung: nach ${fremdWrites.length} Schreibversuchen je fremdem Konto ist Firma A unverändert`, nachFremd === vorher && !nachFremd.includes("FREMD"), nachFremd === vorher ? "" : "Stand weicht ab");
  const waTasks = await (await call(c.WA, "GET", "/api/tasks")).text();
  const waPlan = await (await call(c.WA, "GET", "/api/schedule")).text();
  const waChat = await (await call(c.WA, "GET", "/api/chat")).text();
  const waInbox = await (await call(c.WA, "GET", "/api/notifications")).text();
  step("Trennung: bei der Mitarbeiterin von A kommt nichts Fremdes an (Aufgaben, Plan, Chat, Eingang)", !/FREMD/.test(waTasks + waPlan + waInbox) && !waChat.includes(U.OB.email) && !waChat.includes(U.WB.email));
  const rolesNach = {}; for (const k of ["OB", "WB", "X"]) rolesNach[k] = await roleOf(c[k]);
  step("Trennung: niemand ist dabei in der falschen Firma gelandet", rolesNach.OB === "B:inhaber" && rolesNach.WB === "B:worker" && rolesNach.X.startsWith("-"), JSON.stringify(rolesNach));
  const switchForeign = await call(c.WB, "POST", "/api/employers", { id: kA?.id });
  step("Trennung: Wechsel zu einem fremden Arbeitgeber wird abgelehnt (404)", switchForeign.status === 404);

  /* e) Einladungen: ungültige Rolle, manipuliert, abgelaufen, widerrufen, doppelt, falsches Konto, schon Mitglied */
  const linkAdmin = await call(c.OA, "POST", "/api/company", { action: "invite.link", role: "admin" });
  const linkOwner = await call(c.OA, "POST", "/api/company", { action: "invite.link", role: "owner" });
  step("Einladung: offene Links gibt es nur für Mitarbeiter und Kunden, nie für Admins (400)", linkAdmin.status === 400 && linkOwner.status === 400);
  const N = mk("N"); let n = (await register(N)).cookie;
  const invOwnerRole = await js(await call(c.OA, "POST", "/api/company", { action: "invite", email: N.email, role: "owner" }));
  step("Einladung: eine erfundene Rolle wird zur Mitarbeiter-Einladung, nie zu mehr", invOwnerRole.role === "worker" && Boolean(invOwnerRole.token));
  const tok = invOwnerRole.token || "";
  const bent = await call(n, "POST", `/api/invite/${tok.slice(0, -1)}${tok.endsWith("A") ? "B" : "A"}`);
  step("Einladung: manipulierter Link ist unbekannt (404) und führt in keine Firma", bent.status === 404 && (await roleOf(n)).startsWith("-"));
  if (file) {
    // Abgelaufen: Ablauf in der Ablage zurückdatieren.
    const f = `${process.env.E2E_DATA_DIR}/tmax/invites/${tok}.json`;
    const j = JSON.parse(file.readFileSync(f, "utf8")); j.expiresAt = new Date(Date.now() - 1000).toISOString(); file.writeFileSync(f, JSON.stringify(j));
    const expInfo = await js(await call(null, "GET", `/api/invite/${tok}`));
    const expJoin = await call(n, "POST", `/api/invite/${tok}`);
    step("Einladung: abgelaufener Link zeigt es an, lässt niemanden herein (410) und legt keine Mitgliedschaft an", expInfo.status === "expired" && expJoin.status === 410 && (await roleOf(n)).startsWith("-") && !(await standA()).includes(N.email));
    const expLogin = await codeLogin(N.email, { inviteToken: tok });
    step("Einladung: auch die Anmeldung mit abgelaufenem Link führt in keine Firma", expLogin.status === 200 && (await roleOf(expLogin.cookie)).startsWith("-"));
    const renew = await js(await call(c.OA, "POST", "/api/company", { action: "invite.resend", token: tok }));
    step("Einladung: erneut senden macht den abgelaufenen Link wieder gültig", new Date(renew.expiresAt || 0).getTime() > Date.now() && (await js(await call(null, "GET", `/api/invite/${tok}`))).status === "ok");
  }
  // Doppelt: eine zweite Einladung an dieselbe Adresse löst die erste ab.
  const inv2 = await js(await call(c.OA, "POST", "/api/company", { action: "invite", email: N.email }));
  const oldJoin = await call(n, "POST", `/api/invite/${tok}`);
  const listed = ((await js(await call(c.OA, "GET", "/api/admin/invitations"))).invitations || []).filter((i) => i.email === N.email);
  step("Einladung: doppelt eingeladen gilt nur der neue Link, der alte ist zurückgezogen (410)", Boolean(inv2.token) && inv2.token !== tok && oldJoin.status === 410 && listed.length === 1 && listed[0].token === inv2.token);
  // Widerrufen.
  await call(c.OA, "POST", "/api/company", { action: "invite.revoke", token: inv2.token });
  const revJoin = await call(n, "POST", `/api/invite/${inv2.token}`);
  step("Einladung: widerrufener Link lässt niemanden herein (410)", revJoin.status === 410 && (await roleOf(n)).startsWith("-"));
  const revResend = await call(c.OA, "POST", "/api/company", { action: "invite.resend", token: inv2.token });
  step("Einladung: eine widerrufene Einladung lässt sich nicht wiederbeleben (410)", revResend.status === 410);
  // Annehmen: richtige Firma, richtige Rolle, die Leitung sieht den neuen Stand.
  const inv3 = await js(await call(c.OA, "POST", "/api/company", { action: "invite", email: N.email }));
  const pending = await js(await call(n, "GET", "/api/company"));
  step("Einladung: das eingeladene Konto bekommt die offene Einladung in der App angeboten", (pending.pendingInvites || []).some((i) => i.token === inv3.token && i.companyName === NAME_A));
  { const r = await call(n, "POST", `/api/invite/${inv3.token}`); n = keep(r, n); }
  const ownerView = await js(await call(c.OA, "GET", "/api/company"));
  step("Einladung: angenommen heißt richtige Firma, Rolle Mitarbeiter, und die Leitung sieht es", (await roleOf(n)) === "A:worker" && (ownerView.members || []).some((m) => m.email === N.email && m.memberRole === "worker") && (ownerView.invites || []).some((i) => i.token === inv3.token && i.accepted === true));
  const again = await js(await call(n, "POST", `/api/invite/${inv3.token}`));
  step("Einladung: zweimal annehmen ändert nichts (schon Mitglied)", again.alreadyMember === true && (ownerView.members || []).filter((m) => m.email === N.email).length === 1);
  // Admin-Einladung: nur die eingeladene Adresse, nur die Inhaberin vergibt und verlängert sie.
  const A2 = mk("A2"); let a2 = (await register(A2)).cookie;
  const coAdminInvite = await call(c.AA, "POST", "/api/company", { action: "invite", email: A2.email, role: "admin" });
  const invA2 = await js(await call(c.OA, "POST", "/api/company", { action: "invite", email: A2.email, role: "admin" }));
  const wrongAcc = await call(c.WB, "POST", `/api/invite/${invA2.token}`);
  const wrongAccIn = await call(c.WA, "POST", `/api/invite/${invA2.token}`);
  step("Einladung: Admin-Zugang vergibt nur die Inhaberin, einlösen kann ihn nur die eingeladene Adresse (403)", coAdminInvite.status === 403 && wrongAcc.status === 403 && wrongAccIn.status === 403 && (await roleOf(c.WB)) === "B:worker" && (await roleOf(c.WA)) === "A:worker");
  const coAdminResend = await call(c.AA, "POST", "/api/company", { action: "invite.resend", token: invA2.token });
  step("Einladung: ein Admin verlängert keine Admin-Einladung (403)", coAdminResend.status === 403);
  { const r = await call(a2, "POST", `/api/invite/${invA2.token}`); a2 = keep(r, a2); }
  step("Einladung: die eingeladene Adresse wird Admin der richtigen Firma", (await roleOf(a2)) === "A:admin" && (await call(a2, "GET", "/api/admin/times")).status === 200);
  // Schon Mitglied: ein offener Team-Link und der Firmen-Code ändern keine Rolle.
  const teamLink = await js(await call(c.OA, "POST", "/api/company", { action: "invite.link", role: "worker" }));
  const adminOnLink = await js(await call(c.AA, "POST", `/api/invite/${teamLink.token}`));
  const adminOnCode = await call(c.AA, "POST", "/api/company", { action: "join", code: kA?.inviteCode });
  const clientOnLink = await js(await call(c.CA, "POST", `/api/invite/${teamLink.token}`));
  step("Einladung: wer schon dabei ist, behält seine Rolle (Admin bleibt Admin, Kunde bleibt Kunde)", adminOnLink.alreadyMember === true && adminOnLink.memberRole === "admin" && adminOnCode.status === 200 && (await roleOf(c.AA)) === "A:admin" && (await call(c.AA, "GET", "/api/admin/times")).status === 200 && clientOnLink.memberRole === "client" && (await roleOf(c.CA)) === "A:client");
  // Admin über den Umweg „als Auftraggeber einladen“ umstufen.
  const asClient = await call(c.AA, "POST", "/api/company", { action: "invite", email: A2.email, client: true });
  const asClientOwner = await call(c.OA, "POST", "/api/company", { action: "invite", email: A2.email, client: true });
  step("Einladung: ein Admin wird nicht über „als Kunde einladen“ umgestuft (400), er bleibt Admin", asClient.status === 400 && asClientOwner.status === 400 && (await roleOf(a2)) === "A:admin" && (!file || (stored(`tmax/users/${enc(A2.email)}.json`)?.role === "lead" && stored(`tmax/users/${enc(A2.email)}.json`)?.memberRole === "admin")));
  // Bereits registrierte Adresse: kein zweites Konto, kein stilles Verschieben.
  const dupAccount = await call(c.OA, "POST", "/api/admin/members", { name: "x", email: U.WB.email });
  const dupMember = await call(c.OA, "POST", "/api/admin/members", { name: "x", email: U.WA.email });
  const dupRegister = await register(U.WB);
  step("Einladung: für eine vorhandene Adresse entsteht kein zweites Konto und niemand wird still verschoben (409)", dupAccount.status === 409 && dupMember.status === 409 && dupRegister.status === 409 && (await roleOf(c.WB)) === "B:worker");

  /* f) Rollenwechsel, Entfernen, Inhaberwechsel: gilt sofort, auch für die alte Sitzung */
  const badRole = await call(c.OA, "POST", "/api/company", { action: "member.role", email: U.WA.email, memberRole: "admin" });
  const ownerRole = await call(c.AA, "POST", "/api/company", { action: "member.role", email: U.OA.email, memberRole: "worker" });
  const adminRole = await call(c.OA, "POST", "/api/company", { action: "member.role", email: U.AA.email, memberRole: "worker" });
  step("Rollen: ungültige Rolle 400, Rolle der Inhaberin 403, Admin umstufen 400", badRole.status === 400 && ownerRole.status === 403 && adminRole.status === 400 && (await roleOf(c.AA)) === "A:admin");
  const caOld = c.CA;
  const inspBefore = await call(caOld, "GET", "/api/inspections");
  await call(c.OA, "POST", "/api/company", { action: "member.role", email: U.CA.email, memberRole: "worker" });
  const inspAfter = await call(caOld, "GET", "/api/inspections");
  const chatAfter = await (await call(caOld, "GET", "/api/chat?with=room:team")).text();
  step("Rollen: Kunde wird Mitarbeiterin, die alte Sitzung hat sofort die neuen Rechte (und nur die)", inspBefore.status === 200 && inspAfter.status === 403 && chatAfter.includes("K75 Geheim Teamnachricht"));
  await call(c.OA, "POST", "/api/company", { action: "member.role", email: U.CA.email, memberRole: "client" });
  step("Rollen: zurück zum Kunden sperrt den Team-Chat in derselben Sitzung wieder", !(await (await call(caOld, "GET", "/api/chat?with=room:team")).text()).includes("K75 Geheim Teamnachricht") && (await call(caOld, "GET", "/api/inspections")).status === 200);

  const ownerLeave = await call(c.OA, "POST", "/api/company", { action: "leave" });
  const ownerRemoveSelf = await call(c.OA, "POST", "/api/company", { action: "member.remove", email: U.OA.email });
  const adminRemovesOwner = await call(c.AA, "POST", "/api/company", { action: "member.remove", email: U.OA.email });
  const adminRemovesAdmin = await call(c.AA, "POST", "/api/company", { action: "member.remove", email: A2.email });
  const adminTransfer = await call(c.AA, "POST", "/api/company/transfer", { email: U.AA.email, confirmName: NAME_A });
  const adminTarif = await call(c.AA, "PATCH", "/api/company/tarif", { tarif: "free" });
  const adminCancel = await call(c.AA, "POST", "/api/company", { action: "cancel" });
  const afterOwnerChecks = await js(await call(c.OA, "GET", "/api/company"));
  step("Inhaberin: tritt nicht aus, wird von niemandem entfernt; ein Admin entfernt keinen Admin, überträgt, kündigt und bucht nicht", ownerLeave.status === 400 && ownerRemoveSelf.status === 403 && adminRemovesOwner.status === 403 && adminRemovesAdmin.status === 403 && adminTransfer.status === 403 && adminTarif.status >= 400 && adminCancel.status >= 400 && afterOwnerChecks.isOwner === true && afterOwnerChecks.company?.tarif === "ultra" && !afterOwnerChecks.company?.cancelledAt && (await roleOf(a2)) === "A:admin");

  // Was ein eingeladener Admin darf: die tägliche Leitung wie die Inhaberin, nur die Inhaber-Sachen nicht.
  const adminBlocked = [];
  for (const p of ["inspections", "connectors/activity", "admin/times", "admin/protocol", "admin/invitations", "objects"]) { const r = await call(c.AA, "GET", `/api/${p}`); if (r.status !== 200) adminBlocked.push(`${r.status} ${p}`); }
  const adminFlags = [(await js(await call(c.AA, "GET", "/api/automations"))).isAdmin, (await js(await call(c.AA, "GET", "/api/notes"))).isAdmin, (await js(await call(c.AA, "GET", "/api/plan-release"))).isAdmin];
  const adminAuto = await call(c.AA, "PUT", "/api/automations", { shiftReminder: true });
  const adminInsp = await js(await call(c.AA, "POST", "/api/inspections", { site: "K75 Geheimobjekt", areas: [{ label: "Büros", done: true }] }));
  step("Admin: führt den Alltag wie die Inhaberin (Kontrollen, Hinweise, Automationen, Zeiten, Protokoll, Einladungen)", adminBlocked.length === 0 && adminFlags.every((f) => f === true) && adminAuto.status === 200 && adminInsp.inspection?.byRole === "admin", `${adminBlocked.join(", ")} ${JSON.stringify(adminFlags)} ${adminAuto.status}`);

  // Entfernen: alte Sitzung tot, kein Rückweg über Code oder offenen Link, KI-Zugang beendet.
  const mcpBefore = await mcp(kTokWA);
  const waOld = c.WA;
  const removeWA = await call(c.AA, "POST", "/api/company", { action: "member.remove", email: U.WA.email });
  const waOldAfter = await call(waOld, "GET", "/api/company");
  c.WA = (await codeLogin(U.WA.email)).cookie;
  const waFresh = await js(await call(c.WA, "GET", "/api/company"));
  const waChatAfter = await (await call(c.WA, "GET", "/api/chat?with=room:team")).text();
  const waDocAfter = await call(c.WA, "GET", kDoc?.fileUrl || "/api/files/x");
  step("Entfernen: ein Admin entfernt die Mitarbeiterin, ihre alte Sitzung gilt sofort nicht mehr (401)", removeWA.status === 200 && waOldAfter.status === 401);
  step("Entfernen: neu angemeldet ist sie in keiner Firma und liest nichts mehr von dort", waFresh.company === null && !waChatAfter.includes("K75 Geheim") && waDocAfter.status === 403 && !((await js(await call(c.OA, "GET", "/api/company"))).members || []).some((m) => m.email === U.WA.email));
  const mcpAfter = await mcp(kTokWA);
  step("Entfernen: ihr KI-Zugang (MCP) zur Firma ist beendet", mcpBefore.status === 200 && mcpAfter.status === 401);
  const rejoinCode = await call(c.WA, "POST", "/api/company", { action: "join", code: kA?.inviteCode });
  const rejoinLink = await call(c.WA, "POST", `/api/invite/${teamLink.token}`);
  step("Entfernen: mit dem alten Firmen-Code und dem offenen Team-Link kommt sie nicht zurück (403)", rejoinCode.status === 403 && rejoinLink.status === 403 && (await roleOf(c.WA)).startsWith("-"));
  const reInv = await js(await call(c.OA, "POST", "/api/company", { action: "invite", email: U.WA.email }));
  { const r = await call(c.WA, "POST", `/api/invite/${reInv.token}`); c.WA = keep(r, c.WA); }
  step("Entfernen: zurück geht es nur mit einer neuen Einladung an genau ihre Adresse", (await roleOf(c.WA)) === "A:worker");
  // Admin entfernen: nur die Inhaberin, danach keine Leitungs-Rechte mehr.
  const a2Old = a2;
  const removeA2 = await call(c.OA, "POST", "/api/company", { action: "member.remove", email: A2.email });
  const a2OldAfter = await call(a2Old, "GET", "/api/admin/times");
  a2 = (await codeLogin(A2.email)).cookie;
  step("Entfernen: ein entfernter Admin hat sofort keine Leitungs-Rechte mehr (alte Sitzung 401, neu angemeldet 403)", removeA2.status === 200 && a2OldAfter.status === 401 && (await call(a2, "GET", "/api/admin/times")).status === 403 && (await call(a2, "GET", "/api/admin/overview")).status === 403 && (await roleOf(a2)).startsWith("-"));
  // Selbst austreten: geht, und der Weg zurück per Code bleibt offen (niemand hat sie entfernt).
  let w2Left = await call(w2, "POST", "/api/company", { action: "leave" }); w2 = keep(w2Left, w2);
  const w2After = await roleOf(w2);
  { const r = await call(w2, "POST", "/api/company", { action: "join", code: kA?.inviteCode }); w2 = keep(r, w2); }
  step("Austritt: wer selbst geht, ist sofort draußen und darf per Code wiederkommen", w2Left.status === 200 && w2After.startsWith("-") && (await roleOf(w2)) === "A:worker");

  // Inhaberwechsel.
  const trWrongName = await call(c.OA, "POST", "/api/company/transfer", { email: W2.email, confirmName: "falsch" });
  const trClient = await call(c.OA, "POST", "/api/company/transfer", { email: U.CA.email, confirmName: NAME_A });
  const trForeign = await call(c.OA, "POST", "/api/company/transfer", { email: U.WB.email, confirmName: NAME_A });
  const trWorker = await call(w2, "POST", "/api/company/transfer", { email: W2.email, confirmName: NAME_A });
  step("Inhaberwechsel: falscher Firmenname, Kunde, Fremde und Mitarbeiterin als Absender werden abgelehnt", trWrongName.status === 400 && trClient.status === 400 && trForeign.status === 400 && trWorker.status === 403 && (await roleOf(c.OA)) === "A:inhaber");
  const oaOld = c.OA, w2Old = w2;
  const trOk = await call(c.OA, "POST", "/api/company/transfer", { email: W2.email, confirmName: NAME_A });
  const oaLeadAfter = await call(oaOld, "GET", "/api/admin/times");
  const oaTarifAfter = await call(oaOld, "PATCH", "/api/company/tarif", { tarif: "free" });
  const oaRemoveAfter = await call(oaOld, "POST", "/api/company", { action: "member.remove", email: W2.email });
  const w2LeadAfter = await call(w2Old, "GET", "/api/admin/times");
  const w2View = await js(await call(w2Old, "GET", "/api/company"));
  step("Inhaberwechsel: gilt sofort in beiden alten Sitzungen (alte Inhaberin 403, neue Inhaberin führt)", trOk.status === 200 && oaLeadAfter.status === 403 && oaTarifAfter.status === 403 && oaRemoveAfter.status === 403 && w2LeadAfter.status === 200 && w2View.isOwner === true && w2View.company?.ownerEmail === W2.email);
  step("Inhaberwechsel: es gibt genau eine Inhaberin, die alte ist Mitarbeiterin, Team und Objekte bleiben", (await roleOf(oaOld)) === "A:worker" && (w2View.members || []).filter((m) => m.memberRole === "admin" && m.email === W2.email).length === 1 && (w2View.members || []).some((m) => m.email === U.OA.email && m.memberRole === "worker") && (w2View.company?.sites || []).length === 2 && w2View.company?.tarif === "ultra");
  // Ab hier führt W2 die Firma A.
  c.OA2 = w2Old;

  /* g) Mehrere Arbeitgeber: eine Person, zwei Firmen, keine Firma sieht die Zeiten der anderen */
  await call(c.OB, "PATCH", "/api/absences", { action: "vacationDays", email: U.WB.email, days: 24 });
  const shiftB = (await js(await call(c.WB, "POST", "/api/shifts", { label: "K75 Objekt B", geo: { lat: 48.2, lng: 11.6, accuracy: 18 } }))).shift;
  await call(c.WB, "PATCH", "/api/shifts", { id: shiftB?.id, action: "stop", geo: { lat: 48.2, lng: 11.6, accuracy: 18 } });
  { const r = await call(c.WB, "POST", "/api/company", { action: "join", code: kA?.inviteCode }); c.WB = keep(r, c.WB); }
  const emps = (await js(await call(c.WB, "GET", "/api/employers"))).employers || [];
  step("Arbeitgeber: Beitritt zu einer zweiten Firma behält die erste als weiteren Arbeitgeber", emps.length === 2 && emps.find((e) => e.active)?.id === kA?.id && emps.some((e) => e.id === kB?.id && !e.active) && ((await js(await call(c.OB, "GET", "/api/company"))).members || []).some((m) => m.email === U.WB.email));
  let leakB = "";
  for (const p of [`admin/times?email=${enc(U.WB.email)}`, "admin/times", "admin/live", "admin/overview", `admin/calendar?from=${month}-01&to=${month}-28`, `export?format=csv&who=${enc(U.WB.email)}`, `timesheet?email=${enc(U.WB.email)}`, `profile/card?email=${enc(U.WB.email)}`]) {
    const t = await (await call(c.OA2, "GET", `/api/${p}`)).text();
    if (t.includes("K75 Objekt B") || t.includes(shiftB?.id || "?")) leakB += ` ${p.split("?")[0]}`;
  }
  const cardB = await js(await call(c.OA2, "GET", `/api/profile/card?email=${enc(U.WB.email)}`));
  step("Arbeitgeber: die Leitung von A sieht die Schicht bei B nicht (Zeiten, Live, Kalender, Export, Profilkarte)", Boolean(shiftB?.id) && leakB === "" && cardB.card?.shifts === 0, leakB);
  const timesB = await (await call(c.OB, "GET", `/api/admin/times?email=${enc(U.WB.email)}`)).text();
  step("Arbeitgeber: die Leitung von B sieht ihre Schicht weiter", timesB.includes(shiftB?.id || "?"));
  // Schon bei B dabei, gerade A gewählt: der Code von B wechselt zurück und legt die Stelle nicht neu an.
  { const r = await call(c.WB, "POST", "/api/company", { action: "join", code: kB?.inviteCode }); c.WB = keep(r, c.WB); }
  const balB = ((await js(await call(c.OB, "GET", "/api/absences"))).balances || []).find((b) => b.email === U.WB.email);
  const empsBack = (await js(await call(c.WB, "GET", "/api/employers"))).employers || [];
  step("Arbeitgeber: erneuter Beitritt bei der alten Firma behält Urlaub und Vertragsdaten der Stelle", balB?.entitlement === 24 && empsBack.length === 2 && empsBack.find((e) => e.active)?.id === kB?.id, `Urlaub ${balB?.entitlement}`);
  const switched = await call(c.WB, "POST", "/api/employers", { id: kA?.id }); c.WB = keep(switched, c.WB);
  step("Arbeitgeber: Wechsel zur zweiten Firma gilt sofort, mit der Rolle dort", switched.status === 200 && (await roleOf(c.WB)) === "A:worker" && (await call(c.WB, "GET", "/api/admin/times")).status === 403);

  /* h) Konto löschen: was geht, was bleibt, keine verwaisten Rechte */
  const shiftN = (await js(await call(n, "POST", "/api/shifts", { label: "K75 Geheimobjekt", geo: { lat: 48.137, lng: 11.575, accuracy: 18 } }))).shift;
  await call(n, "PATCH", "/api/shifts", { id: shiftN?.id, action: "stop", geo: { lat: 48.137, lng: 11.575, accuracy: 18 } });
  const tokN = (await js(await call(n, "POST", "/api/connectors", { action: "token.create", label: "K75" }))).token;
  const delWrong = await call(n, "POST", "/api/privacy", { action: "deleteAccount", confirm: "falsch" });
  const delForeign = await call(n, "POST", "/api/privacy", { action: "deleteAccount", confirm: U.WB.email });
  step("Löschen: ohne die eigene Adresse als Bestätigung passiert nichts (400), ein fremdes Konto löscht niemand", delWrong.status === 400 && delForeign.status === 400 && (await roleOf(n)) === "A:worker" && (await roleOf(c.WB)) === "A:worker");
  const delOk = await call(n, "POST", "/api/privacy", { action: "deleteAccount", confirm: N.email });
  const nAfter = await call(n, "GET", "/api/company");
  const membersAfterDel = (await js(await call(c.OA2, "GET", "/api/company"))).members || [];
  step("Löschen: Konto weg, alte Sitzung tot (401), nicht mehr in der Mitgliederliste", delOk.status === 200 && nAfter.status === 401 && !membersAfterDel.some((m) => m.email === N.email));
  step("Löschen: der KI-Zugang (MCP) des gelöschten Kontos ist beendet", Boolean(tokN) && (await mcp(tokN)).status === 401);
  const nLogin = await codeLogin(N.email);
  step("Löschen: eine Anmeldung findet kein Konto mehr (fragt nach dem Namen wie bei einer neuen Person)", nLogin.status === 422);
  if (file) {
    const dir = (p) => { try { return file.readdirSync(`${process.env.E2E_DATA_DIR}/${p}`).length; } catch { return 0; } };
    step("Löschen: Arbeitszeiten für die Firma bleiben als Betriebsunterlage, Sitzungen sind gelöscht", stored(`tmax/users/${enc(N.email)}.json`) === null && dir(`tmax/shifts/${enc(N.email)}`) === 1 && dir(`tmax/sessions/${enc(N.email)}`) === 0);
  }
  const delOwner = await js(await call(c.OB, "POST", "/api/privacy", { action: "deleteAccount", confirm: U.OB.email }));
  const obAfter = await js(await call(c.OB, "GET", "/api/company"));
  const privOB = await js(await call(c.OB, "GET", "/api/privacy"));
  step("Löschen: die Inhaberin stellt einen Antrag mit Frist, Firma und Team bleiben bis dahin bestehen", delOwner.pending === true && Boolean(delOwner.dueBy) && obAfter.isOwner === true && (obAfter.members || []).some((m) => m.email === U.WB.email) && Boolean(privOB.deletionDueBy));
  await call(c.OB, "POST", "/api/privacy", { action: "cancelDeletion" });
  step("Löschen: der Antrag lässt sich zurücknehmen", !(await js(await call(c.OB, "GET", "/api/privacy"))).deletionDueBy);

  /* i) Tarif und Zählung: was vorgesehen ist und was der Server durchsetzt */
  const kC = (await js(await call(c.X, "POST", "/api/company", { action: "create", name: "K75 Firma C" }))).company;
  const tarif0 = await js(await call(c.X, "GET", "/api/company/tarif"));
  step("Tarif: neue Firma startet in Free, gezählt werden 0 Mitarbeiter", Boolean(kC?.id) && tarif0.tarif === "free" && tarif0.mitarbeiter === 0);
  for (const i of [1, 2, 3]) await call(c.X, "POST", "/api/admin/members", { name: `K75 Kraft ${i}`, email: mk(`kraft${i}`).email });
  await call(c.X, "POST", "/api/company", { action: "invite", email: mk("kundec").email, client: true });
  const tarif3 = await js(await call(c.X, "GET", "/api/company/tarif"));
  step("Tarif: Free hat kein Mitglieder-Limit (so vorgesehen, Preis je Kopf), gezählt werden nur Mitarbeiter", tarif3.mitarbeiter === 3 && tarif3.preise?.free === 0 && tarif3.preise?.team > 0);
  const gateAuto = await call(c.X, "PUT", "/api/automations", { sickMode: "auto" });
  const gateWeek = await call(c.X, "PUT", "/api/automations", { weekPlan: true });
  step("Tarif: Funktionen höherer Tarife sperrt der Server (402 in Free)", gateAuto.status === 402 && gateWeek.status === 402);
  await call(c.X, "POST", "/api/company", { action: "member.remove", email: mk("kraft3").email });
  step("Tarif: wer entfernt ist, zählt nicht mehr mit", (await js(await call(c.X, "GET", "/api/company/tarif"))).mitarbeiter === 2);
  const up = [];
  for (const ziel of ["team", "ultra"]) up.push((await call(c.X, "PATCH", "/api/company/tarif", { tarif: ziel })).status);
  const tarifUp = await js(await call(c.X, "GET", "/api/company/tarif"));
  step("Tarif: ohne Bezahl-Schlüssel gibt es weder Plus noch Ultra geschenkt", up.every((n) => n === 503) && tarifUp.tarif === "free" && tarifUp.buchbar === false && tarifUp.abrechnung === false);
  const cancel = await js(await call(c.X, "POST", "/api/company", { action: "cancel", reason: "test" }));
  const afterCancel = await js(await call(c.X, "GET", "/api/company"));
  step("Tarif: Kündigung setzt ein Datum, Team und Daten bleiben", cancel.cancelled === true && Boolean(cancel.effectiveAt) && (afterCancel.members || []).length === 3 && Boolean(afterCancel.company?.cancelledAt));
  const undo = await js(await call(c.X, "POST", "/api/company", { action: "cancel.undo" }));
  step("Tarif: die Kündigung lässt sich zurücknehmen", undo.cancelled === false && !(await js(await call(c.X, "GET", "/api/company"))).company?.cancelledAt);
  // Plus gilt nur über die Firma: für sich allein bucht niemand, ein altes eigenes Plus zählt nicht mehr.
  const WC = mk("WC");
  c.WC = (await register(WC)).cookie;
  { const r = await call(c.WC, "POST", "/api/company", { action: "join", code: kC?.inviteCode }); c.WC = keep(r, c.WC); }
  const own = await call(c.WC, "POST", "/api/me/plan", { on: true });
  const askOk = await call(c.WC, "POST", "/api/me/plan", { ask: true });
  step("Tarif: niemand bucht Plus für sich allein, um Plus bitten geht", own.status === 403 && askOk.status === 200, `Status ${own.status}/${askOk.status}`);
  if (file) {
    const patch = (path, extra) => file.writeFileSync(`${process.env.E2E_DATA_DIR}/${path}`, JSON.stringify({ ...stored(path), ...extra }));
    const mine = async () => (await js(await call(c.WC, "GET", "/api/company"))).company;
    patch(`tmax/users/${enc(WC.email)}.json`, { eigenerTarif: "team" });
    const inFree = await mine();
    patch(`tmax/companies/${kC.id}.json`, { tarif: "ultra" });
    const inUltra = await mine();
    step("Tarif: der Tarif der Firma gilt fürs ganze Team, ein altes eigenes Plus nicht", inFree?.meinTarif === "free" && !inFree?.tarifVon && inUltra?.meinTarif === "ultra" && inUltra?.tarifVon === "firma", `${inFree?.meinTarif}/${inUltra?.meinTarif}`);
  }
}

console.log(failures === 0 ? "\nALLE SCHRITTE BESTANDEN" : `\n${failures} SCHRITT(E) FEHLGESCHLAGEN`);
process.exit(failures === 0 ? 0 : 1);
