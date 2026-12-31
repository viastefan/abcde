#!/usr/bin/env node
/**
 * Daten-Übernahme Selbsttest (13.12.2026) — fährt gegen einen laufenden
 * Server (lokal mit SCHIFTA_OTP_DEV_ECHO=1):
 *   node scripts/import-check.mjs http://localhost:3106
 * Legt eine frische Test-Firma an und übernimmt die Beispieldateien aus
 * scripts/import-samples: Pland-Mitarbeiter/-Objekte/-Dienste (mit
 * Fehler- und Duplikatzeilen), eine .ics-Datei, 1200 Zeilen in
 * Abschnitten, doppelte Übernahme (idempotent), Vorlagen CSV/XLSX
 * (Rundreise), Fehlerprotokoll, Rückgängig.
 */
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const BASE = process.argv[2] || "http://localhost:3106";
const DIR = join(dirname(fileURLToPath(import.meta.url)), "import-samples");
let failed = 0;
let passed = 0;
const check = (name, ok, detail = "") => {
  ok ? passed++ : failed++;
  console.log(`${ok ? "OK  " : "FEHL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

async function req(path, { method = "GET", body, cookie, raw } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  if (raw) return { status: res.status, buf: Buffer.from(await res.arrayBuffer()), type: res.headers.get("content-type") };
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  const m = (res.headers.get("set-cookie") || "").match(/tmax_session=([^;]*)/);
  return { status: res.status, data, cookie: m && m[1] ? `tmax_session=${m[1]}` : null };
}

async function freshAdmin(tag) {
  const email = `imp-${tag}-${Date.now()}@beispiel.de`;
  const r1 = await req("/api/auth/code/request", { method: "POST", body: { email } });
  const r2 = await req("/api/auth/code/verify", { method: "POST", body: { email, code: r1.data?.devCode, name: `Import ${tag}` } });
  await req("/api/company", { method: "POST", cookie: r2.cookie, body: { action: "create", name: `Importfirma ${tag}` } });
  return r2.cookie;
}

const api = (cookie, body) => req("/api/admin/import", { method: "POST", cookie, body });

/** Ganze Übernahme wie der Assistent: analysieren → prüfen → in Abschnitten ausführen. */
async function importFile(cookie, fileName, buf, { kind, defaultDecision = "skip" } = {}) {
  const a = await api(cookie, { action: "analyze", fileName, data: buf.toString("base64"), kind });
  if (a.status !== 200) return { analyze: a };
  const { rows, mapping } = a.data;
  const c = await api(cookie, { action: "check", kind: a.data.kind, mapping, rows });
  let batchId;
  let last;
  const t0 = Date.now();
  for (let i = 0; i < rows.length; i += 250) {
    last = await api(cookie, {
      action: "run", kind: a.data.kind, mapping, rows: rows.slice(i, i + 250), offset: i, batchId, fileName,
      source: a.data.preset, defaultDecision, rowsTotal: rows.length, consent: true, final: i + 250 >= rows.length,
    });
    batchId = last.data?.batchId;
  }
  return { analyze: a, check: c, run: last, batchId, ms: Date.now() - t0 };
}

(async () => {
  console.log(`Daten-Übernahme Selbsttest gegen ${BASE}\n`);
  const admin = await freshAdmin("a");
  // Eigene Domain je Lauf: Konten sind global (E-Mail), Läufe stören sich so nicht.
  const tag = `t${Date.now().toString(36)}`;
  const file = (n) => Buffer.from(readFileSync(join(DIR, n), "utf8").replaceAll("@beispiel-reinigung.de", `@${tag}.beispiel-reinigung.de`));

  // Ohne Einwilligung schreibt der Server nichts.
  const noConsent = await api(admin, { action: "run", kind: "customers", mapping: { name: 0 }, rows: [["X"]] });
  check("ohne Einwilligung → 400", noConsent.status === 400, `Status ${noConsent.status}`);

  // 1 Mitarbeiter (Pland)
  const emp = await importFile(admin, "pland-mitarbeiter.csv", file("pland-mitarbeiter.csv"));
  check("Pland erkannt", emp.analyze.data.preset === "pland" && emp.analyze.data.kind === "employees", `${emp.analyze.data.preset}/${emp.analyze.data.kind}`);
  const s = emp.check.data.summary;
  check("Prüfung: 2 gut, 1 Fehler, 1 Duplikat", s.ok === 2 && s.errors === 1 && s.duplicates === 1, JSON.stringify(s));
  const bad = emp.check.data.checks.find((c) => c.row === 4);
  check("Fehler zeilengenau (Zeile 4)", bad && bad.errors.length > 0, bad?.errors.join(" | "));
  const ec = emp.run.data.batch?.counts;
  check("Mitarbeiter: 2 neu, 1 übersprungen, 1 nicht übernommen", ec?.created === 2 && ec?.skipped === 1 && ec?.failed === 1, JSON.stringify(ec));

  // Nicht eingeladen
  const list = await req("/api/admin/import", { cookie: admin });
  const pend = (list.data.pendingInvites || []).map((p) => p.email);
  check("importiert, noch nicht eingeladen (2 Personen)", pend.length === 2 && pend.includes(`anna.kowalski@${tag}.beispiel-reinigung.de`), pend.join(", "));

  // 2 Objekte
  const obj = await importFile(admin, "pland-objekte.csv", file("pland-objekte.csv"));
  const oc = obj.run.data.batch?.counts;
  check("Objekte: 2 neu", oc?.created === 2, JSON.stringify(oc));

  // 3 Dienste
  const dien = await importFile(admin, "pland-dienste.csv", file("pland-dienste.csv"));
  const dc = dien.run.data.batch?.counts;
  check("Dienste: 2 neu, 1 nicht übernommen", dc?.created === 2 && dc?.failed === 1, JSON.stringify(dc));
  const log = await req(`/api/admin/import?log=${dien.batchId}`, { cookie: admin, raw: true });
  check("Fehlerprotokoll als CSV", log.status === 200 && log.buf.toString().includes("Zeile"), log.type || "");

  // 4 Doppelt übernehmen → idempotent
  const again = await importFile(admin, "pland-dienste.csv", file("pland-dienste.csv"));
  const ac = again.run.data.batch?.counts;
  check("zweite Übernahme legt nichts doppelt an", ac?.created === 0 && ac?.skipped === 2, JSON.stringify(ac));

  // 5 Kalender (.ics)
  // Die Serie beginnt nächste Woche: Vergangenes wird nicht eingelesen, ein festes Datum läuft ab.
  const from = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10).replaceAll("-", "");
  const ics = await importFile(admin, "kalender.ics", Buffer.from(file("kalender.ics").toString("utf8").replaceAll("20261221", from)));
  check(".ics erkannt (Kalender, 3 Termine)", ics.analyze.data.preset === "kalender" && ics.analyze.data.rows.length === 3, `${ics.analyze.data.preset}, ${ics.analyze.data.rows?.length}`);
  check(".ics: 3 Einsätze angelegt", ics.run.data.batch?.counts.created === 3, JSON.stringify(ics.run.data.batch?.counts));

  // 6 1200 Zeilen in Abschnitten
  const big = await importFile(admin, "gross-1200.csv", file("gross-1200.csv"));
  const bc = big.run.data.batch?.counts;
  check("1200 Zeilen in 5 Abschnitten übernommen", bc?.created === 1200, `${JSON.stringify(bc)}, ${big.ms} ms`);

  // 7 Vorlagen
  for (const kind of ["employees", "customers", "sites", "schedule", "tasks", "times"]) {
    const csv = await req(`/api/admin/import?template=${kind}`, { cookie: admin, raw: true });
    const xlsx = await req(`/api/admin/import?template=${kind}&format=xlsx`, { cookie: admin, raw: true });
    const back = await api(admin, { action: "analyze", fileName: `vorlage.xlsx`, data: xlsx.buf.toString("base64") });
    check(`Vorlage ${kind} CSV+XLSX, XLSX wieder lesbar`, csv.status === 200 && xlsx.buf[0] === 0x50 && back.status === 200 && back.data.kind === kind, `erkannt: ${back.data?.kind}`);
  }

  // 8 Rückgängig
  const undo = await api(admin, { action: "undo", batchId: big.batchId });
  check("Rückgängig entfernt 1200", undo.status === 200 && undo.data.removed === 1200, JSON.stringify(undo.data));
  const undo2 = await api(admin, { action: "undo", batchId: big.batchId });
  check("zweimal Rückgängig → 409", undo2.status === 409, `Status ${undo2.status}`);
  const undoEmp = await api(admin, { action: "undo", batchId: emp.batchId });
  check("Rückgängig Mitarbeiter: Personen mit Einsätzen bleiben", undoEmp.status === 200 && undoEmp.data.kept.length === 2, JSON.stringify(undoEmp.data));

  // 9 Fremde Firma sieht keine Charge
  const other = await freshAdmin("b");
  const foreign = await api(other, { action: "undo", batchId: dien.batchId });
  check("fremde Firma: Charge nicht gefunden (404)", foreign.status === 404, `Status ${foreign.status}`);
  const foreignLog = await req(`/api/admin/import?log=${dien.batchId}`, { cookie: other });
  check("fremde Firma: Protokoll 404", foreignLog.status === 404, `Status ${foreignLog.status}`);

  // 10 iCal-Adresse ins interne Netz wird abgelehnt
  const ssrf = await api(admin, { action: "analyze", icsUrl: "https://127.0.0.1/x.ics" });
  check("iCal-Adresse ins interne Netz → 400", ssrf.status === 400, `Status ${ssrf.status}`);

  console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
