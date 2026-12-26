#!/usr/bin/env node
/**
 * Belohnungs-System Selbsttest (13.12.2026).
 *   node scripts/game-check.mjs http://localhost:3106
 * Teil A (ohne Server, eigener Datenordner): Idempotenz, Ketten-Prüfung,
 * Manipulation wird erkannt, gleichzeitige Buchungen, ausgeschaltet = 0.
 * Teil B (gegen den laufenden Server mit Demo-Login): Rechte, Anfrage
 * ohne Abbuchung, Bestätigen bucht ab, Ablehnen mit Nachricht,
 * eingelöst, Korrektur nur mit Grund, Danke nicht an sich selbst.
 */
import { mkdtempSync, readdirSync, readFileSync, writeFileSync, statSync } from "fs";
import { tmpdir } from "os";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const BASE = process.argv[2] || "http://localhost:3106";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let failed = 0, passed = 0;
const check = (name, ok, detail = "") => {
  ok ? passed++ : failed++;
  console.log(`${ok ? "OK  " : "FEHL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

/* ── Teil A ─────────────────────────────────────────────── */
const dataDir = mkdtempSync(join(tmpdir(), "game-check-"));
process.env.SCHIFTA_DATA_DIR = dataDir;
process.env.SCHIFTA_DATA_BACKEND = "file";
delete process.env.BLOB_READ_WRITE_TOKEN;
const require = createRequire(import.meta.url);
const jiti = require("jiti")(ROOT, { interopDefault: true });
const game = jiti(join(ROOT, "src/lib/game.ts"));

const C = "firma-test", U = "anna@test.de";
const a1 = await game.awardCoins({ companyId: C, userEmail: U, kind: "schicht", coins: 0, reason: "Schicht", refId: "s1" });
const a2 = await game.awardCoins({ companyId: C, userEmail: U, kind: "schicht", coins: 0, reason: "Schicht", refId: "s1" });
check("Ereignis bucht Punkte aus den Einstellungen", a1.coinsAwarded === 10, `${a1.coinsAwarded}`);
check("dasselbe Ereignis zweimal = einmal gebucht", a2.coinsAwarded === 0 && a2.balance === 10, `balance ${a2.balance}`);
const par = await Promise.all(Array.from({ length: 6 }, () => game.awardCoins({ companyId: C, userEmail: U, kind: "kontrolle", coins: 0, reason: "Kontrolle", refId: "k1" })));
check("6 gleichzeitige Buchungen desselben Ereignisses = eine", par.filter((p) => p.coinsAwarded > 0).length === 1);
await game.awardCoins({ companyId: C, userEmail: U, kind: "aufgabe", coins: 99, reason: "Alt", refId: "t1" });
let led = await game.listLedger(C, U);
check("Altart „aufgabe“ wird zu Checkliste mit Punkten aus Einstellungen", led.some((e) => e.kind === "checkliste" && e.coins === 8));
let v = game.verifyLedger(led);
check("Kette lückenlos", v.ok && v.checked === 3, JSON.stringify(v));
// Manipulation: Punkte einer Buchung auf der Platte ändern.
const findFiles = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? findFiles(p) : [p]; });
const file = findFiles(dataDir).find((p) => p.includes("ledger") && readFileSync(p, "utf8").includes('"kontrolle"'));
const raw = readFileSync(file, "utf8");
writeFileSync(file, raw.replace(/"coins":\s*15/, '"coins": 500'));
led = await game.listLedger(C, U);
v = game.verifyLedger(led);
check("geänderte Buchung wird erkannt", !v.ok && v.broken >= 1, JSON.stringify(v));
writeFileSync(file, raw);
await game.saveGameSettings(C, { enabled: false });
const off = await game.awardCoins({ companyId: C, userEmail: U, kind: "schicht", coins: 0, reason: "Schicht", refId: "s2" });
check("ausgeschaltet = keine Punkte", off.coinsAwarded === 0);
const lvl = game.levelFor(160);
check("Stufe ab 150 = Verlässlich", lvl.name === "Verlässlich" && lvl.nextName === "Stütze des Teams");

/* ── Teil B ─────────────────────────────────────────────── */
async function req(path, { method = "GET", body, cookie } = {}) {
  const res = await fetch(`${BASE}${path}`, { method, headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined, redirect: "manual" });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  const m = (res.headers.get("set-cookie") || "").match(/tmax_session=([^;]*)/);
  return { status: res.status, data, cookie: m && m[1] ? `tmax_session=${m[1]}` : null };
}
const admin = (await req("/api/auth/demo", { method: "POST", body: { as: "admin" } })).cookie;
const worker = (await req("/api/auth/demo", { method: "POST", cookie: admin, body: { as: "worker" } })).cookie;
check("ohne Sitzung 401", (await req("/api/game/me")).status === 401);
check("Mitarbeiter auf Admin-Route 403", (await req("/api/game/admin", { cookie: worker })).status === 403);
check("Mitarbeiter darf nicht korrigieren", (await req("/api/game/admin", { method: "POST", cookie: worker, body: { action: "correct", email: "x@y.de", coins: 500, reason: "Geschenk für mich" } })).status === 403);
const adm = await req("/api/game/admin", { cookie: admin });
check("Admin sieht Team ohne Rangliste (alphabetisch)", adm.status === 200 && Array.isArray(adm.data.team) && adm.data.team.every((t, i, a) => i === 0 || a[i - 1].name.localeCompare(t.name, "de") <= 0));
await req("/api/game/admin", { method: "POST", cookie: admin, body: { action: "settings", settings: { ...adm.data.settings, enabled: true } } });
const meW0 = (await req("/api/game/me", { cookie: worker })).data;
const wEmail = adm.data.team.find((t) => t.name && meW0 && t.balance === meW0.balance)?.email;
const workerEmail = (await req("/api/auth/me", { cookie: worker })).data?.user?.email || wEmail;
check("Korrektur ohne Grund 400", (await req("/api/game/admin", { method: "POST", cookie: admin, body: { action: "correct", email: workerEmail, coins: 50, reason: "" } })).status === 400);
const corr = await req("/api/game/admin", { method: "POST", cookie: admin, body: { action: "correct", email: workerEmail, coins: 100, reason: "Selbsttest Gutschrift" } });
check("Korrektur mit Grund bucht", corr.status === 200, JSON.stringify(corr.data).slice(0, 80));
const rw = await req("/api/game/admin", { method: "POST", cookie: admin, body: { action: "reward-create", title: `Testprämie ${Date.now()}`, cost: 30 } });
const rewards = (await req("/api/game/admin", { cookie: admin })).data.rewards;
const reward = rewards.find((r) => r.cost === 30 && r.title.startsWith("Testprämie"));
check("Prämie angelegt", rw.status === 200 && !!reward);
const before = (await req("/api/game/me", { cookie: worker })).data;
const ask = await req("/api/game/redeem", { method: "POST", cookie: worker, body: { rewardId: reward.id } });
const after = (await req("/api/game/me", { cookie: worker })).data;
check("Anfrage bucht nichts ab", ask.status === 200 && after.balance === before.balance && after.available === before.available - 30, `${before.balance}/${after.balance}/${after.available}`);
check("doppelte Anfrage 409", (await req("/api/game/redeem", { method: "POST", cookie: worker, body: { rewardId: reward.id } })).status === 409);
let red = (await req("/api/game/admin", { cookie: admin })).data.redemptions.find((r) => r.rewardId === reward.id && r.status === "angefragt");
const dec = await req("/api/game/admin", { method: "POST", cookie: admin, body: { action: "decide", redemptionId: red.id, decision: "bestaetigt" } });
const afterOk = (await req("/api/game/me", { cookie: worker })).data;
check("Bestätigen bucht ab, Status aktiv", dec.status === 200 && afterOk.balance === before.balance - 30 && afterOk.redemptions.some((r) => r.id === red.id && r.status === "aktiv"));
const dec2 = await req("/api/game/admin", { method: "POST", cookie: admin, body: { action: "decide", redemptionId: red.id, decision: "bestaetigt" } });
const afterOk2 = (await req("/api/game/me", { cookie: worker })).data;
check("zweites Bestätigen bucht nicht doppelt", dec2.status !== 200 || afterOk2.balance === afterOk.balance, `${dec2.status}`);
const used = await req("/api/game/admin", { method: "POST", cookie: admin, body: { action: "used", redemptionId: red.id } });
check("aktiv → eingelöst", used.status === 200 && (await req("/api/game/me", { cookie: worker })).data.redemptions.some((r) => r.id === red.id && r.status === "eingeloest"));
await req("/api/game/redeem", { method: "POST", cookie: worker, body: { rewardId: reward.id } });
red = (await req("/api/game/admin", { cookie: admin })).data.redemptions.find((r) => r.rewardId === reward.id && r.status === "angefragt");
const b2 = (await req("/api/game/me", { cookie: worker })).data.balance;
await req("/api/game/admin", { method: "POST", cookie: admin, body: { action: "decide", redemptionId: red.id, decision: "abgelehnt", message: "Diesen Monat leider nicht." } });
const afterNo = (await req("/api/game/me", { cookie: worker })).data;
check("Ablehnen: Punkte bleiben, Nachricht sichtbar", afterNo.balance === b2 && afterNo.redemptions.some((r) => r.id === red.id && r.status === "abgelehnt" && r.message === "Diesen Monat leider nicht."));
check("Kette des Mitarbeiters intakt", afterNo.chain.ok, JSON.stringify(afterNo.chain));
check("keine Rangliste in /api/game/me", !("ranking" in afterNo) && !("leaderboard" in afterNo));
const team = await req("/api/game/team", { cookie: worker });
check("Team ohne Punkte", team.status === 200 && team.data.team.every((m) => !("balance" in m) && !("lifetime" in m)));
check("Danke an sich selbst 400", (await req("/api/game/team", { method: "POST", cookie: worker, body: { email: workerEmail } })).status === 400);
check("Danke an Fremde 404/403", [403, 404].includes((await req("/api/game/team", { method: "POST", cookie: worker, body: { email: "fremd@nirgendwo.de" } })).status));
await req("/api/game/admin", { method: "POST", cookie: admin, body: { action: "reward-delete", id: reward.id } });
await req("/api/game/admin", { method: "POST", cookie: admin, body: { action: "correct", email: workerEmail, coins: -100, reason: "Selbsttest zurückgenommen" } });

console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
process.exit(failed ? 1 : 0);
