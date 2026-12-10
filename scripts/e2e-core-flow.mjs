#!/usr/bin/env node
/**
 * Schifta Kernfluss-Test (E2E über die echte API, kein Mock):
 *   Registrieren → Login → Stempeln (Start) → Story-Moment (Foto + Notiz)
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
function step(name, ok, extra = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures += 1;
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
  return res;
}
async function register(user) {
  const res = await fetch(`${BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(user),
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

/* 2) Stempeln: Schicht starten */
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
const stopRes = await call(emp, "PATCH", "/api/shifts", { id: shiftId, action: "stop", geo: { lat: 48.137, lng: 11.575, accuracy: 20 } });
const stopData = await stopRes.json().catch(() => ({}));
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
  pdfRes.status === 200 && pdfBuf.subarray(0, 5).toString() === "%PDF-" && pdfText.includes("Session-Story") && pdfText.includes("Spiegel"),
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
const joinWrong = await call(emp, "POST", "/api/company", { action: "join", code: "XXXXXX" });
step("Beitritt mit falschem Code wird abgelehnt", joinWrong.status === 404);
const joinRes = await call(emp, "POST", "/api/company", { action: "join", code: companyData.company?.inviteCode });
const joinData = await joinRes.json().catch(() => ({}));
step("Beitritt per Code", joinRes.status === 200 && joinData.company?.name === "E2E Reinigung GmbH");
// Der Beitritt setzt die Mitarbeiter-Rolle — die Antwort trägt die
// frische Session (Rolle „solo"), die der Test ab hier nutzt.
emp = (joinRes.headers.get("set-cookie") || "").split(";")[0] || emp;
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
    (sysData.dataBackend === "memory" || sysData.dataBackend === "blob") &&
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
    reportText.includes("Session-Story") &&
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
  availRes.status === 200 && availData.availability?.weekly?.[0]?.from === "07:00" && availData.availability?.weekly?.[6] === "off",
);
const availAdmRes = await call(adm, "GET", `/api/availability?email=${encodeURIComponent(EMP.email)}`);
const availAdmData = await availAdmRes.json().catch(() => ({}));
step("Admin liest Mitarbeiter-Verfügbarkeit", availAdmRes.status === 200 && availAdmData.availability?.weekly?.[0]?.to === "15:00");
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
const kontoOpenRes = await call(emp, "GET", "/api/absences");
const kontoOpen = await kontoOpenRes.json().catch(() => ({}));
step(
  "Urlaubskonto zeigt 3 offene Tage",
  kontoOpenRes.status === 200 && kontoOpen.vacation?.pendingDays === 3 && kontoOpen.vacation?.entitlement === 30,
  `offen=${kontoOpen.vacation?.pendingDays}`,
);
const decideRes = await call(adm, "PATCH", "/api/absences", { action: "decide", id: absenceId, decision: "genehmigt" });
step("Admin genehmigt den Urlaub", decideRes.status === 200);
const kontoRes = await call(emp, "GET", "/api/absences");
const konto = await kontoRes.json().catch(() => ({}));
step(
  "Urlaubskonto gebucht (3 genehmigt, 27 übrig)",
  konto.vacation?.approvedDays === 3 && konto.vacation?.remaining === 27,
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
step("Urlaubskonto rechnet mit 25 (22 übrig)", konto2.vacation?.entitlement === 25 && konto2.vacation?.remaining === 22);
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

/* 27) Einsatzort mit Radius: Stempel weit außerhalb → Markierung + Admin-Hinweis */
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
  "Stempel weit außerhalb → Schicht markiert (kein Blocken)",
  farRes.status === 201 &&
    farData.shift?.geoFlag?.siteName === "Fitnessstudio" &&
    farData.shift?.geoFlag?.at === "start" &&
    farData.shift?.geoFlag?.distanceM > 200,
  farData.shift?.geoFlag ? `${farData.shift.geoFlag.distanceM} m entfernt` : "keine Markierung",
);
const notifAdm2Res = await call(adm, "GET", "/api/notifications");
const notifAdm2 = await notifAdm2Res.json().catch(() => ({}));
step(
  "Admin wird über den Standort-Stempel benachrichtigt",
  (notifAdm2.notifications || []).some((n) => n.kind === "geo.flag"),
);
await call(emp, "PATCH", "/api/shifts", { id: farData.shift?.id, action: "stop", geo: { lat: 48.35, lng: 11.85, accuracy: 15 } });
const nearRes = await call(emp, "POST", "/api/shifts", {
  label: "Fitnessstudio",
  geo: { lat: 48.137, lng: 11.575, accuracy: 10 },
});
const nearData = await nearRes.json().catch(() => ({}));
step("Stempel am Einsatzort → keine Markierung", nearRes.status === 201 && !nearData.shift?.geoFlag);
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
  startAt: driveShift?.startAt,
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

/* 32) Stufe 3: Offline-Stempel (Phase H), Zeit-Freigaben (9.4), Automationen (9.5) */
// Sicherheitshalber: keine laufende Schicht der Mitarbeiterin offen lassen.
const preShiftsRes = await call(emp, "GET", "/api/shifts");
const preShifts = await preShiftsRes.json().catch(() => ({}));
for (const s of preShifts.shifts || []) {
  if (s.status === "running" || s.status === "paused") {
    await call(emp, "PATCH", "/api/shifts", { id: s.id, action: "stop" });
  }
}
// Offline erfasster Start: Geräte-Zeit 3 Std. zurück wird übernommen + markiert.
const offlineStart = new Date(Date.now() - 3 * 3600_000).toISOString();
const offStartRes = await call(emp, "POST", "/api/shifts", { label: "Offline-Test", clientAt: offlineStart });
const offStart = await offStartRes.json().catch(() => ({}));
step(
  "Offline-Start übernimmt die Geräte-Zeit und markiert die Schicht",
  offStartRes.status === 201 &&
    offStart.shift?.offline === true &&
    Math.abs(new Date(offStart.shift?.startAt || 0).getTime() - new Date(offlineStart).getTime()) < 5000,
);
const offlineEnd = new Date(Date.now() - 2 * 3600_000).toISOString();
const offStopRes = await call(emp, "PATCH", "/api/shifts", {
  id: offStart.shift?.id,
  action: "stop",
  clientAt: offlineEnd,
});
const offStop = await offStopRes.json().catch(() => ({}));
step(
  "Offline-Stopp übernimmt die Geräte-Zeit",
  offStopRes.status === 200 &&
    offStop.shift?.status === "done" &&
    Math.abs(new Date(offStop.shift?.endAt || 0).getTime() - new Date(offlineEnd).getTime()) < 5000,
);
// Unplausible Geräte-Zeit (Zukunft) wird nicht übernommen.
const futureRes = await call(emp, "POST", "/api/shifts", {
  label: "Zukunfts-Test",
  clientAt: new Date(Date.now() + 3600_000).toISOString(),
});
const futureData = await futureRes.json().catch(() => ({}));
step(
  "Geräte-Zeit in der Zukunft wird ehrlich verworfen",
  futureRes.status === 201 && !futureData.shift?.offline,
);
if (futureData.shift?.id) {
  await call(emp, "PATCH", "/api/shifts", { id: futureData.shift.id, action: "stop" });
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
// Abschluss direkt beim Ausstempeln (Zustand + Kurztext).
const coStartRes = await call(emp, "POST", "/api/shifts", { label: "Objekt E2E" });
const coStart = await coStartRes.json().catch(() => ({}));
const coStopRes = await call(emp, "PATCH", "/api/shifts", {
  id: coStart.shift?.id,
  action: "stop",
  closeout: { condition: "stark", note: "Küche stark verschmutzt" },
});
const coStop = await coStopRes.json().catch(() => ({}));
step(
  "Schicht-Abschluss wird beim Ausstempeln gespeichert",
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
step("Abschluss lässt sich nach dem Ausstempeln nachtragen", coLateRes.status === 200 && coLate.shift?.closeout?.condition === "leicht");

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
  items: [
    { label: "Allzweckreiniger", qty: "5 Flaschen" },
    { label: "Müllbeutel 120 l", qty: "2 Rollen" },
  ],
  note: "Für das E2E Bürohaus",
});
const matCreate = await matCreateRes.json().catch(() => ({}));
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

/* 43) Mitarbeiter-Zugang per Mail-Muster (Bündel 3): Admin legt den
   Mitarbeiter an → Identifikationsnummer + vorläufiges Passwort →
   Login damit → Zwang zum eigenen Passwort → vorläufiges Passwort
   danach ungültig → Zurücksetzen erzeugt einen neuen Einmal-Zugang. */
const NEWBIE = { name: "E2E Neu Kollege", email: `e2e-neu-${stamp}@test.local` };
const memberCreateRes = await call(adm, "POST", "/api/admin/members", NEWBIE);
const memberCreate = await memberCreateRes.json().catch(() => ({}));
const newbieAccess = memberCreate.member || {};
const tempExpiryMs = newbieAccess.expiresAt ? new Date(newbieAccess.expiresAt).getTime() - Date.now() : 0;
step(
  "Zugang: Admin legt Mitarbeiter an (ID + vorläufiges Passwort, 7 Tage gültig)",
  memberCreateRes.status === 201 &&
    /^\d{6}$/.test(newbieAccess.loginId || "") &&
    Boolean(newbieAccess.tempPassword) &&
    tempExpiryMs > 6 * 24 * 3600 * 1000 &&
    tempExpiryMs < 8 * 24 * 3600 * 1000,
  `ID ${newbieAccess.loginId || "—"}`,
);
async function loginAttempt(identifier, password) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, cookie: (res.headers.get("set-cookie") || "").split(";")[0] };
}
const wrongTemp = await loginAttempt(newbieAccess.loginId, "falsch-1234");
step("Zugang: Falsches vorläufiges Passwort wird abgelehnt", wrongTemp.status === 401);
const tempLogin = await loginAttempt(newbieAccess.loginId, newbieAccess.tempPassword);
step(
  "Zugang: Login mit ID + vorläufigem Passwort verlangt das eigene Passwort",
  tempLogin.status === 200 && tempLogin.data.mustSetPassword === true && tempLogin.cookie.includes("tmax_session"),
);
const setPwRes = await fetch(`${BASE}/api/auth/set-password`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Cookie: tempLogin.cookie },
  body: JSON.stringify({ password: "eigenes-passwort-1" }),
});
step("Zugang: Eigenes Passwort vergeben", setPwRes.status === 200);
const tempAgain = await loginAttempt(newbieAccess.loginId, newbieAccess.tempPassword);
step("Zugang: Vorläufiges Passwort ist nach der Vergabe ungültig", tempAgain.status === 401);
const ownLogin = await loginAttempt(newbieAccess.loginId, "eigenes-passwort-1");
step(
  "Zugang: Login mit ID + eigenem Passwort klappt (kein Zwang mehr)",
  ownLogin.status === 200 && ownLogin.data.mustSetPassword === false,
);
const ownTasks = await (await call(ownLogin.cookie, "GET", "/api/tasks")).json().catch(() => ({}));
step("Zugang: Neuer Mitarbeiter landet als Arbeitskraft in der Firma (Scope „own“)", ownTasks.scope === "own");
const resetRes = await call(adm, "PATCH", "/api/admin/members", { action: "resetAccess", email: NEWBIE.email });
const resetData = await resetRes.json().catch(() => ({}));
const resetAccess = resetData.member || {};
step(
  "Zugang: Admin setzt den Zugang zurück (neue ID + neues vorläufiges Passwort)",
  resetRes.status === 200 && Boolean(resetAccess.tempPassword) && Boolean(resetAccess.loginId),
);
const oldPwAfterReset = await loginAttempt(resetAccess.loginId, "eigenes-passwort-1");
step("Zugang: Nach dem Zurücksetzen gilt das alte Passwort nicht mehr", oldPwAfterReset.status === 401);
const newTempLogin = await loginAttempt(resetAccess.loginId, resetAccess.tempPassword);
step(
  "Zugang: Neues vorläufiges Passwort verlangt erneut die Passwort-Vergabe",
  newTempLogin.status === 200 && newTempLogin.data.mustSetPassword === true,
);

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

console.log(failures === 0 ? "\nALLE SCHRITTE BESTANDEN" : `\n${failures} SCHRITT(E) FEHLGESCHLAGEN`);
process.exit(failures === 0 ? 0 : 1);
