/**
 * Figuren als PNG mit durchsichtigem Grund bauen: node scripts/figuren/bauen.mjs <Zielordner> [figur …]
 * Umgebung: CHROME (Pfad), PW (playwright index.mjs), MODULE (node_modules mit three, three-bvh-csg, three-mesh-bvh), N (Durchgänge), SIZE,
 * NACHT (0 oder 1, sonst beide), MODELL=1 schreibt zusätzlich <figur>.modell für das drehbare Haus (WalkNative.swift).
 */
import http from "http"; import { readFileSync, writeFileSync, mkdirSync } from "fs"; import { join, dirname, extname } from "path"; import { fileURLToPath } from "url";
const here = dirname(fileURLToPath(import.meta.url)), [out, ...only] = process.argv.slice(2), E = process.env; mkdirSync(out, { recursive: true });
const ALLE = ["haus", "schluessel", "chat", "kalender", "aufgaben", "markt", "buero", "hotel", "kaufhaus", "praxis", "schule", "kita", "wohnen", "halle", "oeffentlich", "gastro", "fitness", "autohaus"];
/** Diese baut fein.html (ausführlich), der Rest kommt aus szene.html. */
const FEIN = ["haus", "markt", "buero", "hotel", "kaufhaus", "praxis", "schule", "kita", "wohnen", "halle", "oeffentlich", "gastro", "fitness", "autohaus"];
const { chromium } = await import(E.PW || "playwright");
const srv = http.createServer((q, s) => { const p = q.url.split("?")[0]; const f = p.startsWith("/m/") && !p.includes("..") ? join(E.MODULE, p.slice(3)) : join(here, !E.MODELL && FEIN.includes(new URL(q.url, "http://x").searchParams.get("figur")) ? "fein.html" : "szene.html"); try { const body = readFileSync(f); s.writeHead(200, { "Content-Type": extname(f) === ".js" ? "text/javascript" : "text/html" }).end(body); } catch { s.writeHead(404).end(); } }).listen(0);
const b = await chromium.launch({ executablePath: E.CHROME, args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const f of only.length ? only : ALLE) for (const n of E.NACHT ? [+E.NACHT] : [0, 1]) {
  const p = await b.newPage(); p.on("pageerror", (e) => console.log("Fehler", f, e.message)); p.on("console", (m) => m.type() === "error" && console.log(m.text()));
  await p.goto(`http://localhost:${srv.address().port}/?figur=${f}&nacht=${n}&size=${E.SIZE || 720}&n=${E.N || 40}${E.DREH ? `&dreh=${E.DREH}` : ""}${E.MODELL ? "&modell=1" : ""}`, { waitUntil: "commit" });
  await p.waitForFunction(() => document.title === "fertig", null, { timeout: 400000 });
  const url = await p.evaluate(() => document.getElementById("bild").toDataURL("image/png"));
  writeFileSync(join(out, `${f}${n ? "-nacht" : ""}.png`), Buffer.from(url.split(",")[1], "base64"));
  if (E.MODELL && !n) { const m = await p.evaluate(() => window.modell), teil = (a) => Buffer.concat([Buffer.from(Uint32Array.of(a.length / 6).buffer), Buffer.from(Int16Array.from(a, (v, i) => Math.round(v * (i % 6 < 3 ? 8000 : 32000))).buffer)]); writeFileSync(join(out, `${f}.modell`), Buffer.concat([teil(m.a.concat(m.b)), teil(m.in), teil(m.tuer)])); console.log("Ecken", (m.a.length + m.b.length) / 6, m.in.length / 6, m.tuer.length / 6); }
  await p.close(); console.log(f, n ? "dunkel" : "hell");
}
await b.close(); srv.close();
