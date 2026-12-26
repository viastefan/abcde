/**
 * Figuren als PNG mit durchsichtigem Grund bauen: node scripts/figuren/bauen.mjs <Zielordner> [figur …]
 * Umgebung: CHROME (Pfad), PW (playwright index.mjs), THREE (Ordner des Pakets three), N (Durchgänge), SIZE.
 */
import http from "http"; import { readFileSync, writeFileSync, mkdirSync } from "fs"; import { join, dirname, extname } from "path"; import { fileURLToPath } from "url";
const here = dirname(fileURLToPath(import.meta.url)), [out, ...only] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const { chromium } = await import(process.env.PW || "playwright");
const srv = http.createServer((q, s) => { const p = q.url.split("?")[0]; const f = p.startsWith("/three/") ? join(process.env.THREE, p.slice(7)) : join(here, "szene.html"); try { s.writeHead(200, { "Content-Type": extname(f) === ".js" ? "text/javascript" : "text/html" }).end(readFileSync(f)); } catch { s.writeHead(404).end(); } }).listen(0);
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
for (const f of only.length ? only : ["haus", "schluessel", "chat", "kalender", "aufgaben"]) for (const n of [0, 1]) {
  const p = await b.newPage(); p.on("pageerror", (e) => console.log("Fehler", f, e.message)); p.on("console", (m) => m.type() === "error" && console.log(m.text()));
  await p.goto(`http://localhost:${srv.address().port}/?figur=${f}&nacht=${n}&size=${process.env.SIZE || 720}&n=${process.env.N || 40}${process.env.DREH ? `&dreh=${process.env.DREH}` : ""}`, { waitUntil: "commit" });
  await p.waitForFunction(() => document.title === "fertig", null, { timeout: 400000 });
  const url = await p.evaluate(() => document.getElementById("bild").toDataURL("image/png"));
  writeFileSync(join(out, `${f}${n ? "-nacht" : ""}.png`), Buffer.from(url.split(",")[1], "base64")); await p.close(); console.log(f, n ? "dunkel" : "hell");
}
await b.close(); srv.close();
