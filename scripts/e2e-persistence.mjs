#!/usr/bin/env node
/**
 * Stundello Backend-Test (Bündel 7) — Persistenz, Job-Endpunkt, Konkurrenz:
 *   Server A (Datei-Backend) → Registrieren → Firma → 8 parallele
 *   Schreibvorgänge auf denselben Firmen-Datensatz → Job-Lauf mit
 *   CRON_SECRET → Server-Neustart (Server B, gleiches Datenverzeichnis)
 *   → Login + Firma sind noch da.
 *
 * Aufruf:  node scripts/e2e-persistence.mjs
 * Erwartet einen fertigen Production-Build (npm run build).
 * Exit-Code 0 = alle Schritte bestanden. Bei Fehlern bleibt das
 * Datenverzeichnis zur Diagnose stehen (Pfad wird ausgegeben).
 */
import { spawn } from "child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const NEXT_BIN = join(ROOT, "node_modules", "next", "dist", "bin", "next");
const CRON_SECRET = "e2e-cron-secret";
const ADMIN = { name: "Persistenz Chef", email: "persist-chef@test.local", password: "testpass123" };
const COMPANY_NAME = "Persistenz Reinigung GmbH";

let failures = 0;
function step(name, ok, extra = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures += 1;
}

const dataDir = mkdtempSync(join(tmpdir(), "schifta-e2e-data-"));
const children = [];

function startServer(port) {
  const env = { ...process.env };
  delete env.RESEND_API_KEY;
  delete env.BLOB_READ_WRITE_TOKEN;
  Object.assign(env, {
    SCHIFTA_DATA_BACKEND: "file",
    SCHIFTA_DATA_DIR: dataDir,
    CRON_SECRET,
    SCHIFTA_RATELIMIT_MULTIPLIER: "100",
    SCHIFTA_OTP_DEV_ECHO: "1",
    NODE_ENV: "production",
  });
  const child = spawn(process.execPath, [NEXT_BIN, "start", "-p", String(port)], {
    cwd: ROOT,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.push(child);
  return child;
}

async function waitForHealth(port, tries = 120) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(`http://localhost:${port}/api/health`);
      if (res.ok) return await res.json();
    } catch {
      /* noch nicht oben */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server auf Port ${port} wurde nicht gesund.`);
}

async function stopServer(child) {
  if (child.exitCode !== null) return;
  child.kill("SIGTERM");
  await Promise.race([
    new Promise((r) => child.once("exit", r)),
    new Promise((r) => setTimeout(r, 8000)),
  ]);
  if (child.exitCode === null) child.kill("SIGKILL");
}

async function call(base, cookie, method, path, body, headers = {}) {
  return fetch(`${base}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

function readJsonFiles(subdir) {
  try {
    return readdirSync(join(dataDir, subdir))
      .filter((f) => f.endsWith(".json"))
      .map((f) => JSON.parse(readFileSync(join(dataDir, subdir, f), "utf8")));
  } catch {
    return [];
  }
}

let keepData = false;
try {
  /* ── Server A ─────────────────────────────────────────────── */
  const baseA = "http://localhost:3211";
  const serverA = startServer(3211);
  const healthA = await waitForHealth(3211);
  step("Persistenz: Server A gesund, Datei-Backend dauerhaft", healthA.data?.backend === "file" && healthA.data?.durable === true);

  /* Job-Endpunkt: Schutz + Lauf */
  const jobsAnon = await call(baseA, null, "POST", "/api/jobs/run");
  step("Jobs: Ohne Secret geschlossen (401)", jobsAnon.status === 401, `Status ${jobsAnon.status}`);
  const jobsWrong = await call(baseA, null, "POST", "/api/jobs/run", undefined, { Authorization: "Bearer falsch" });
  step("Jobs: Falsches Secret abgelehnt (401)", jobsWrong.status === 401, `Status ${jobsWrong.status}`);
  const jobsRes = await call(baseA, null, "POST", "/api/jobs/run", undefined, { Authorization: `Bearer ${CRON_SECRET}` });
  const jobsData = await jobsRes.json().catch(() => ({}));
  step(
    "Jobs: Lauf mit Secret ok (Selbsttest bestanden, keine Fehler)",
    jobsRes.status === 200 && jobsData.report?.selfTest?.ok === true && (jobsData.report?.errors || []).length === 0,
    JSON.stringify(jobsData.report?.errors || []),
  );

  /* Registrieren + Firma anlegen */
  const codeRes = await call(baseA, null, "POST", "/api/auth/code/request", { email: ADMIN.email });
  const codeData = await codeRes.json().catch(() => ({}));
  const regRes = await call(baseA, null, "POST", "/api/auth/register", { name: ADMIN.name, email: ADMIN.email, code: codeData.devCode || "" });
  const cookieA = (regRes.headers.get("set-cookie") || "").split(";")[0];
  step("Persistenz: Admin registriert (Server A)", regRes.status === 200 && cookieA.includes("tmax_session"), `Status ${regRes.status}`);
  const compRes = await call(baseA, cookieA, "POST", "/api/company", { action: "create", name: COMPANY_NAME });
  const compData = await compRes.json().catch(() => ({}));
  step("Persistenz: Firma angelegt", compRes.status === 201 && compData.company?.name === COMPANY_NAME);

  /* 8 parallele Schreibvorgänge auf denselben Firmen-Datensatz:
     keiner darf verloren gehen oder den Datensatz zerbrechen —
     der Versionszähler muss alle Schreibvorgänge zählen. */
  const workdaySets = [
    [0, 1, 2, 3, 4],
    [0, 1, 2, 3, 4, 5],
    [1, 2, 3, 4, 5],
    [0, 2, 4],
    [5, 6],
    [0, 6],
    [1, 3, 5],
    [0, 1, 2, 3, 4, 5, 6],
  ];
  const companiesBefore = readJsonFiles("tmax/companies");
  const versionBefore = companiesBefore[0]?._v || 0;
  const parallel = await Promise.all(
    workdaySets.map((workdays) => call(baseA, cookieA, "POST", "/api/admin/calendar", { workdays })),
  );
  step(
    "Konkurrenz: 8 parallele Firmen-Schreibvorgänge alle erfolgreich",
    parallel.every((r) => r.status === 200),
    parallel.map((r) => r.status).join(","),
  );
  const companiesAfter = readJsonFiles("tmax/companies");
  const recordAfter = companiesAfter.find((c) => c.name === COMPANY_NAME);
  step(
    "Konkurrenz: Datensatz heil, Versionszähler zählt alle Schreibvorgänge",
    Boolean(recordAfter) &&
      (recordAfter._v || 0) >= versionBefore + workdaySets.length &&
      workdaySets.some((set) => JSON.stringify(set) === JSON.stringify(recordAfter.workdays)),
    `_v ${versionBefore} → ${recordAfter?._v}`,
  );

  /* Mail-Warteschlange: Die Willkommens-Mail liegt (ohne Schlüssel)
     als wartender Eintrag auf der Platte statt verloren zu gehen. */
  await new Promise((r) => setTimeout(r, 800));
  const queueFiles = readJsonFiles("tmax/mailqueue");
  step(
    "Warteschlange: Willkommens-Mail wartet als Datensatz (kein Schlüssel gesetzt)",
    queueFiles.length >= 1 && queueFiles.every((j) => j.status === "pending" || j.status === "failed"),
    `${queueFiles.length} Einträge`,
  );
  const healthQueue = await (await fetch(`${baseA}/api/health`)).json();
  step(
    "Warteschlange: Gesundheits-Endpunkt zählt wartende Mails",
    typeof healthQueue.mail?.queue?.pending === "number" && healthQueue.mail.queue.pending >= 1,
  );

  /* Nutzer-Datensatz trägt Versionsfeld (Migration/Schreibweg) */
  const users = readJsonFiles("tmax/users");
  step(
    "Persistenz: Nutzer-Datensatz auf der Platte versioniert",
    users.some((u) => u.email === ADMIN.email && typeof u._v === "number" && u._v >= 1),
  );

  /* ── Neustart: Server B mit demselben Datenverzeichnis ───── */
  await stopServer(serverA);
  const baseB = "http://localhost:3212";
  const serverB = startServer(3212);
  const healthB = await waitForHealth(3212);
  step("Persistenz: Server B gesund (gleiches Verzeichnis)", healthB.data?.backend === "file");

  const codeB = await (await call(baseB, null, "POST", "/api/auth/code/request", { email: ADMIN.email })).json().catch(() => ({}));
  const loginRes = await call(baseB, null, "POST", "/api/auth/code/verify", { email: ADMIN.email, code: codeB.devCode || "" });
  const cookieB = (loginRes.headers.get("set-cookie") || "").split(";")[0];
  step("Persistenz: Login nach Neustart funktioniert — Daten haben überlebt", loginRes.status === 200 && cookieB.includes("tmax_session"), `Status ${loginRes.status}`);
  const compBRes = await call(baseB, cookieB, "GET", "/api/company");
  const compB = await compBRes.json().catch(() => ({}));
  step("Persistenz: Firma nach Neustart unverändert vorhanden", compB.company?.name === COMPANY_NAME);

  const jobsB = await call(baseB, null, "POST", "/api/jobs/run", undefined, { Authorization: `Bearer ${CRON_SECRET}` });
  const jobsBData = await jobsB.json().catch(() => ({}));
  step(
    "Jobs: Lauf auf Server B verarbeitet die Warteschlange weiter",
    jobsB.status === 200 && typeof jobsBData.report?.mail?.processed === "number",
  );

  await stopServer(serverB);
} catch (err) {
  keepData = true;
  step(`Ablauf-Fehler: ${err instanceof Error ? err.message : err}`, false);
} finally {
  for (const child of children) await stopServer(child);
  if (failures === 0 && !keepData) {
    rmSync(dataDir, { recursive: true, force: true });
  } else {
    console.log(`Datenverzeichnis zur Diagnose: ${dataDir}`);
  }
}

console.log(failures === 0 ? "\nALLE SCHRITTE BESTANDEN" : `\n${failures} SCHRITT(E) FEHLGESCHLAGEN`);
process.exit(failures === 0 ? 0 : 1);
