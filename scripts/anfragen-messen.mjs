#!/usr/bin/env node
/**
 * Zählt die Anfragen eines offenen, unbenutzten App-Fensters (Stefan, 30.12.2026: 13 Millionen Anfragen bei Vercel).
 *   BASE=http://localhost:3415 node scripts/anfragen-messen.mjs [admin|worker] [Sekunden]
 * Braucht Playwright (PW=/pfad/zu/node_modules, Standard /home/claude/pw) und die Beispiel-Firma (/demo-start).
 * Stand 30.12.2026: vorher 28 je Minute, Ziel unter 12 in der ersten Minute und 0 danach.
 */
import { createRequire } from "module";
const { chromium } = createRequire((process.env.PW || "/home/claude/pw") + "/")("playwright");
const BASE = (process.env.BASE || "http://localhost:3415").replace(/\/$/, "");
const as = process.argv[2] || "admin", sek = Number(process.argv[3] || 180);
const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const p = await (await b.newContext({ viewport: { width: 1280, height: 800 }, locale: "de-DE" })).newPage();
await p.goto(`${BASE}/demo-start?as=${as}`);
await p.waitForURL("**/app**", { timeout: 150000 });
await p.waitForTimeout(8000);
const n = {}, perMin = [];
let all = 0, t0 = Date.now();
p.on("request", (r) => {
  const u = new URL(r.url());
  if (u.origin !== BASE) return;
  const k = u.pathname.startsWith("/_next") ? "/_next/…" : u.pathname;
  n[k] = (n[k] || 0) + 1; all += 1;
  const m = Math.floor((Date.now() - t0) / 60000); perMin[m] = (perMin[m] || 0) + 1;
});
await p.waitForTimeout(sek * 1000);
console.log(`${as}: ${all} Anfragen in ${sek} s. Je Minute: ${Array.from({ length: Math.ceil(sek / 60) }, (_, i) => perMin[i] || 0).join(", ")}`);
for (const [k, v] of Object.entries(n).sort((x, y) => y[1] - x[1]).slice(0, 20)) console.log(String(v).padStart(4), k);
await b.close();
