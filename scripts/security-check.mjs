#!/usr/bin/env node
/**
 * Sicherheits-Selbsttest (Sicherheits-Runde, 13.12.2026).
 *
 * Fährt gegen einen laufenden Stundello-Server (lokal mit
 * SCHIFTA_OTP_DEV_ECHO=1, z. B. `node scripts/security-check.mjs
 * http://localhost:3106`) die Negativ-Tests: Wer NICHT darf, MUSS
 * scheitern — das Scheitern ist der Nachweis.
 *
 *   • ohne Sitzung → 401 an allen sensiblen Routen
 *   • Mitarbeiter → 403 an Admin-Routen (Freigabe, Lohn, Import, Audit)
 *   • fremde Firma (frisch registriertes Konto mit eigener Firma) →
 *     keine Daten der Demo-Firma: Zeiten freigeben 404, Datei-Zugriff
 *     403, Audit ohne fremde Einträge, Import-Chargen leer
 *   • Freigabe-Sperre: freigegebene Schicht → erneut entscheiden 409,
 *     Kraft ändert/löscht 409, Korrektur ohne Grund 400, mit Grund 201
 *     und das Original bleibt unverändert
 *   • Abmelden beendet die Sitzung wirklich (altes Cookie → 401)
 *
 * Gibt je Prüfung eine Zeile aus und endet mit Exit-Code 1 bei Fehlern.
 * Echte Mails werden nicht verschickt (Demo-Firma / Dev-Echo).
 */
const BASE = process.argv[2] || "http://localhost:3106";
let failed = 0;
let passed = 0;

function check(name, ok, detail = "") {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "OK  " : "FEHL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

async function req(path, { method = "GET", body, cookie } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  let data = null;
  const text = await res.text();
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  const set = res.headers.get("set-cookie") || "";
  const m = set.match(/tmax_session=([^;]*)/);
  return { status: res.status, data, cookie: m && m[1] ? `tmax_session=${m[1]}` : null };
}

async function demo(as) {
  const r = await req("/api/auth/demo", { method: "POST", body: { as } });
  return r.cookie;
}

async function freshAdmin(tag) {
  const email = `sec-${tag}-${Date.now()}@beispiel.de`;
  const r1 = await req("/api/auth/code/request", { method: "POST", body: { email } });
  const code = r1.data?.devCode;
  if (!code) throw new Error("Kein devCode — läuft der Server mit SCHIFTA_OTP_DEV_ECHO=1?");
  const r2 = await req("/api/auth/code/verify", { method: "POST", body: { email, code, name: `Fremd ${tag}` } });
  const cookie = r2.cookie;
  await req("/api/company", { method: "POST", cookie, body: { action: "create", name: `Fremdfirma ${tag}` } });
  return { email, cookie };
}

(async () => {
  console.log(`Sicherheits-Selbsttest gegen ${BASE}\n`);

  /* 1 — ohne Sitzung */
  const anon = [
    ["GET", "/api/admin/times"],
    ["PATCH", "/api/admin/times"],
    ["POST", "/api/admin/times"],
    ["GET", "/api/admin/audit"],
    ["GET", "/api/admin/payroll/export?month=2026-12"],
    ["GET", "/api/admin/import"],
    ["POST", "/api/admin/import"],
    ["GET", "/api/shifts"],
    ["GET", "/api/game/me"],
    ["GET", "/api/game/admin"],
    ["GET", "/api/files/tmax/documents/x/files/a.pdf"],
    ["GET", "/api/export"],
    ["GET", "/api/company"],
  ];
  for (const [method, path] of anon) {
    const r = await req(path, { method, body: method === "GET" ? undefined : {} });
    check(`ohne Sitzung ${method} ${path} → 401`, r.status === 401, `Status ${r.status}`);
  }

  /* 2 — Mitarbeiter an Admin-Routen */
  const worker = await demo("worker");
  const admin = await demo("admin");
  const workerDenied = [
    ["GET", "/api/admin/times"],
    ["PATCH", "/api/admin/times", { decision: "freigegeben", ids: ["x"] }],
    ["POST", "/api/admin/times", { shiftId: "x", reason: "test", startAt: "2026-01-01T08:00:00Z", endAt: "2026-01-01T09:00:00Z" }],
    ["GET", "/api/admin/audit"],
    ["GET", "/api/admin/payroll/export?month=2026-12"],
    ["GET", "/api/admin/import"],
    ["POST", "/api/admin/import", { action: "run", kind: "employees", rows: [] }],
    ["GET", "/api/game/admin"],
  ];
  for (const [method, path, body] of workerDenied) {
    const r = await req(path, { method, body, cookie: worker });
    check(`Mitarbeiter ${method} ${path} → 403`, r.status === 403, `Status ${r.status}`);
  }

  /* 3 — Freigabe-Sperre an einer Demo-Schicht */
  const times = await req("/api/admin/times", { cookie: admin });
  const rows = Array.isArray(times.data?.times) ? times.data.times : [];
  let target = rows.find((r) => r.approval?.status === "freigegeben" && !r.correctsShiftId);
  if (!target) {
    const open = rows.find((r) => !r.approval);
    if (open) {
      const d = await req("/api/admin/times", { method: "PATCH", cookie: admin, body: { decision: "freigegeben", ids: [open.id] } });
      check("Admin gibt eine offene Schicht frei → 200", d.status === 200, `Status ${d.status}`);
      const again = await req("/api/admin/times", { cookie: admin });
      target = (again.data?.times || []).find((r) => r.id === open.id);
    }
  }
  if (target) {
    check("Freigabe trägt Prüfsumme + Schnappschuss", Boolean(target.approval?.digest && target.approval?.snapshot), target.approvalCheck);
    check("Freigabe-Prüfung stimmt (ok)", target.approvalCheck === "ok" || target.approvalCheck === "ohne-pruefsumme", target.approvalCheck);
    const re = await req("/api/admin/times", { method: "PATCH", cookie: admin, body: { decision: "zurueck", ids: [target.id], comment: "Test" } });
    check("Freigegebene Schicht erneut entscheiden → 409", re.status === 409, `Status ${re.status}`);
    const noReason = await req("/api/admin/times", {
      method: "POST",
      cookie: admin,
      body: { shiftId: target.id, startAt: target.startAt, endAt: target.endAt, breakMinutes: 0, reason: "" },
    });
    check("Korrektur ohne Begründung → 400", noReason.status === 400, `Status ${noReason.status}`);
    const end = new Date(new Date(target.startAt).getTime() + 3 * 3600_000).toISOString();
    const fix = await req("/api/admin/times", {
      method: "POST",
      cookie: admin,
      body: { shiftId: target.id, startAt: target.startAt, endAt: end, breakMinutes: 15, reason: "Ende war falsch erfasst (Sicherheits-Test)" },
    });
    check("Korrektur mit Begründung → 201 (neuer, verweisender Eintrag)", fix.status === 201 && fix.data?.correction?.correctsShiftId === target.id, `Status ${fix.status}`);
    const after = await req("/api/admin/times", { cookie: admin });
    const orig = (after.data?.times || []).find((r) => r.id === target.id);
    check("Original bleibt unverändert lesbar", Boolean(orig) && orig.startAt === target.startAt && orig.endAt === target.endAt && orig.approvalCheck === target.approvalCheck);
    // Die Kraft selbst darf ihre freigegebene Schicht nicht ändern oder löschen.
    if (target.userEmail === "demo-kerstin@beispiel.de") {
      const del = await req("/api/shifts", { method: "PATCH", cookie: worker, body: { id: target.id, action: "delete" } });
      check("Kraft löscht freigegebene Schicht → 409", del.status === 409, `Status ${del.status}`);
      const ed = await req("/api/shifts", { method: "PATCH", cookie: worker, body: { id: target.id, action: "edit", label: "X" } });
      check("Kraft ändert freigegebene Schicht → 409", ed.status === 409, `Status ${ed.status}`);
    }
  } else {
    check("Demo-Firma hat eine Schicht zum Freigeben", false, "keine Schicht gefunden");
  }

  /* 4 — fremde Firma */
  const foreign = await freshAdmin("b");
  const ft = await req("/api/admin/times", { cookie: foreign.cookie });
  const leakT = (ft.data?.times || []).some((r) => String(r.userEmail).includes("beispiel.de") && r.userEmail !== foreign.email);
  check("Fremde Firma sieht keine Demo-Zeiten", ft.status === 200 && !leakT, `Status ${ft.status}`);
  if (target) {
    const fd = await req("/api/admin/times", { method: "PATCH", cookie: foreign.cookie, body: { decision: "zurueck", ids: [target.id], comment: "fremd" } });
    check("Fremde Firma entscheidet Demo-Schicht → 404", fd.status === 404, `Status ${fd.status}`);
    const fc = await req("/api/admin/times", {
      method: "POST",
      cookie: foreign.cookie,
      body: { shiftId: target.id, startAt: target.startAt, endAt: target.endAt, reason: "fremder Zugriff" },
    });
    check("Fremde Firma korrigiert Demo-Schicht → 404", fc.status === 404, `Status ${fc.status}`);
  }
  const fa = await req("/api/admin/audit", { cookie: foreign.cookie });
  const leakA = (fa.data?.entries || []).some((e) => String(e.actorEmail).startsWith("demo-"));
  check("Fremde Firma sieht kein Demo-Audit", fa.status === 200 && !leakA, `${(fa.data?.entries || []).length} Einträge`);
  const fi = await req("/api/admin/import", { cookie: foreign.cookie });
  check("Fremde Firma sieht keine fremden Import-Chargen", fi.status === 200 && (fi.data?.batches || []).length === 0, `Status ${fi.status}`);
  const fg = await req("/api/game/admin", { cookie: foreign.cookie });
  const leakG = JSON.stringify(fg.data || {}).includes("demo-kerstin");
  check("Fremde Firma sieht keine Demo-Belohnungen", !leakG, `Status ${fg.status}`);
  // Dateien: Ein Demo-Dokument/Avatar-Pfad darf der fremden Firma nicht ausgespielt werden.
  const comp = await req("/api/company", { cookie: admin });
  const demoCompanyId = comp.data?.company?.id;
  if (demoCompanyId) {
    const ff = await req(`/api/files/tmax/documents/${demoCompanyId}/files/test.pdf`, { cookie: foreign.cookie });
    check("Fremde Firma liest Demo-Datei → 403", ff.status === 403, `Status ${ff.status}`);
  }
  const fw = await req(`/api/files/tmax/shifts/${encodeURIComponent(encodeURIComponent("demo-kerstin@beispiel.de"))}/x/story/a.jpg`, { cookie: foreign.cookie });
  check("Fremde Firma liest Schicht-Foto der Demo-Kraft → 403", fw.status === 403, `Status ${fw.status}`);

  // Dieselbe Trennung mit einmal mehr dekodierter Adresse, wie sie bei Vercel ankommt.
  const fw2 = await req("/api/files/tmax/shifts/demo-kerstin%40beispiel.de/x/story/a.jpg", { cookie: foreign.cookie });
  check("Fremde Firma liest Schicht-Foto der Demo-Kraft (Adresse einfach kodiert) → 403", fw2.status === 403, `Status ${fw2.status}`);
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const av = await req("/api/profile", { method: "PATCH", cookie: foreign.cookie, body: { avatar: png } });
  const avUrl = av.data?.me?.avatarUrl || "";
  if (avUrl.startsWith("/api/files/")) {
    for (const [name, url] of [["wie gespeichert", avUrl], ["einmal weniger kodiert", decodeURIComponent(avUrl)]]) {
      const own = await req(url, { cookie: foreign.cookie });
      check(`Eigenes Profilbild lädt (${name}) → 200`, own.status === 200, `Status ${own.status}`);
      const anon = await req(url);
      check(`Profilbild ohne Anmeldung (${name}) → 401`, anon.status === 401, `Status ${anon.status}`);
    }
  }

  /* 5 — Abmelden widerruft die Sitzung */
  const other = await freshAdmin("c");
  const before = await req("/api/company", { cookie: other.cookie });
  await req("/api/auth/logout", { method: "POST", cookie: other.cookie });
  const afterOut = await req("/api/shifts", { cookie: other.cookie });
  check("Abmelden: altes Cookie danach → 401", before.status === 200 && afterOut.status === 401, `vorher ${before.status}, nachher ${afterOut.status}`);

  /* 6 — Code-Login: falsche Codes werden begrenzt */
  const victim = `sec-otp-${Date.now()}@beispiel.de`;
  await req("/api/auth/code/request", { method: "POST", body: { email: victim } });
  let lastStatus = 0;
  let blocked = false;
  for (let i = 0; i < 8; i++) {
    const r = await req("/api/auth/code/verify", { method: "POST", body: { email: victim, code: "000000" } });
    lastStatus = r.status;
    if (r.status === 429 || /zu viele|gesperrt|neuen Code/i.test(String(r.data?.error || ""))) blocked = true;
  }
  check("Falsche Codes: nach wenigen Versuchen gesperrt", blocked, `letzter Status ${lastStatus}`);

  /* 7 — Kopfzeilen */
  const head = await fetch(`${BASE}/login`);
  const h = (k) => head.headers.get(k) || "";
  check("Header: CSP gesetzt", h("content-security-policy").length > 0);
  // 22.12.2026: Die Middleware hatte die Richtlinie auf „frame-ancestors" verkürzt. Geprüft wird jetzt die App-Seite selbst.
  const appHead = await fetch(`${BASE}/app`, { method: "HEAD", redirect: "manual" });
  const appCsp = appHead.headers.get("content-security-policy") || "";
  check("Header: volle CSP auf /app (default-src, script-src, frame-ancestors)", /default-src 'self'/.test(appCsp) && /script-src/.test(appCsp) && /frame-ancestors/.test(appCsp), appCsp.slice(0, 60));
  const apiHead = await fetch(`${BASE}/api/health`);
  check("Header: volle CSP auch auf /api", /default-src 'self'/.test(apiHead.headers.get("content-security-policy") || ""));
  check("Header: HSTS gesetzt", h("strict-transport-security").includes("max-age"));
  check("Header: nosniff", h("x-content-type-options") === "nosniff");
  check("Header: Referrer-Policy", h("referrer-policy").length > 0);

  console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen.`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
