/**
 * Prüft scripts/sicherung.mjs gegen die Attrappe: sichern, nur Neues holen, zurückholen, Verlust, Aufräumen, Beschädigung.
 * Aufruf: node scripts/sicherung-check.mjs
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), dir = mkdtempSync(join(tmpdir(), "sicherung-")), ablage = join(dir, "ablage");
const PORT = "4596", STORE = "vercel_blob_rw_neustore_x", KEY = "ab".repeat(32);
const server = spawn(process.execPath, [join(here, "blob-attrappe.mjs"), PORT], { stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r) => server.stdout.once("data", r));
process.env.BLOB_ATTRAPPE = `http://127.0.0.1:${PORT}`;
await import("./blob-attrappe.mjs");
const { del, get, list, put } = await import("@vercel/blob");

let bad = 0;
const check = (name, ok, more = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : ` ${more}`}`); if (!ok) bad += 1; };
const write = (path, value, contentType) => put(path, value, { token: STORE, access: "private", addRandomSuffix: false, allowOverwrite: true, contentType });
const blobs = async (prefix) => { const out = []; let cursor; do { const p = await list({ token: STORE, prefix, cursor }); out.push(...p.blobs); cursor = p.hasMore ? p.cursor : undefined; } while (cursor); return out; };
const read = async (path) => { const hit = (await blobs(path)).find((b) => b.pathname === path); if (!hit) return null; const r = await get(hit.url, { token: STORE, access: "private" }); return { typ: r.blob.contentType, data: Buffer.from(await new Response(r.stream).arrayBuffer()) }; };
const run = (args, env = {}) => {
  const r = spawnSync(process.execPath, ["--import", join(here, "blob-attrappe.mjs"), join(here, "sicherung.mjs"), ...args], { encoding: "utf8", env: { ...process.env, SICHERUNG_TOKEN: STORE, SICHERUNG_SCHLUESSEL: KEY, SICHERUNG_ORDNER: ablage, ...env } });
  return { code: r.status, out: r.stdout + r.stderr };
};
const dateien = (d) => readdirSync(d, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
const staende = () => readdirSync(join(ablage, "staende")).sort();
const pause = () => new Promise((r) => setTimeout(r, 1100)); // Stände heißen nach der Sekunde

try {
  check("Leerer Speicher gibt eine Meldung, keinen leeren Stand", run(["sichern"]).code === 1 && !existsSync(join(ablage, "staende")));

  const user = "tmax/users/a%40b.de.json", photo = "tmax/users/a%40b.de/avatar/1.png", bild = Buffer.from([137, 80, 0, 255, 10, 13]);
  await write(user, JSON.stringify({ name: "Geheimname", _v: 3 }), "application/json");
  await write(photo, bild, "image/png");
  for (let i = 0; i < 1100; i += 1) await write(`tmax/viele/${i}.json`, JSON.stringify({ i }), "application/json");

  let r = run(["sichern"]);
  check("Erste Sicherung holt alles, auch über 1000 Einträge", r.code === 0 && /1102 Einträge, davon 1102 neu/.test(r.out), r.out);
  const erster = staende()[0].slice(0, -5);
  const klartext = dateien(ablage).some((f) => f.includes("b.de") || readFileSync(f).includes("Geheimname") || readFileSync(f).includes("tmax/"));
  check("Auf der Platte steht nichts lesbar, weder Inhalt noch Pfad", !klartext);
  check("Nur der eigene Benutzer darf lesen", dateien(ablage).every((f) => (statSync(f).mode & 0o077) === 0));
  check("Prüfung besteht", run(["pruefen"]).code === 0);
  check("Nicht fällig: kein zweiter Stand", run(["sichern", "--wenn-faellig"]).code === 0 && staende().length === 1);

  await write(user, JSON.stringify({ name: "Neuer Name", _v: 4 }), "application/json");
  await pause();
  r = run(["sichern"]);
  check("Zweite Sicherung holt nur das Geänderte", /1102 Einträge, davon 1 neu/.test(r.out), r.out);

  const ziel = join(dir, "ziel");
  r = run(["zurueck", `--nach=${ziel}`, `--stand=${erster}`]);
  check("Zurück in einen Ordner: alter Stand, Byte für Byte", r.code === 0 && dateien(ziel).length === 1102 && JSON.parse(readFileSync(join(ziel, user))).name === "Geheimname" && readFileSync(join(ziel, photo)).equals(bild), r.out);
  check("Voller Zielordner wird abgelehnt", run(["zurueck", `--nach=${ziel}`]).code === 1);

  await del((await blobs()).filter((b) => b.pathname !== user).map((b) => b.url), { token: STORE });
  await write(user, JSON.stringify({ name: "Nach dem Verlust" }), "application/json");
  await pause();
  r = run(["sichern"]);
  check("Plötzlicher Verlust wird gemeldet, ältere Stände bleiben", /plötzlich nur noch 1 statt 1102/.test(r.out) && staende().length === 3, r.out);
  const zweiter = staende()[1].slice(0, -5);

  check("Zurück in den Speicher nur mit ausdrücklichem Ziel", run(["zurueck", "--in-den-speicher", `--stand=${zweiter}`]).code === 1 && (await blobs()).length === 1);
  const ZIEL = { ZIEL_TOKEN: STORE };
  r = run(["zurueck", "--in-den-speicher", `--stand=${zweiter}`, "--probe"], ZIEL);
  check("Probe schreibt nichts", r.code === 0 && /1101 zu schreiben/.test(r.out) && (await blobs()).length === 1, r.out);
  r = run(["zurueck", "--in-den-speicher", `--stand=${zweiter}`, "--nur=tmax/users/"], ZIEL);
  check("Nur ein Teil lässt sich zurückholen", r.code === 0 && (await blobs()).length === 2, r.out);
  r = run(["zurueck", "--in-den-speicher", `--stand=${zweiter}`], ZIEL);
  const pic = await read(photo);
  check("Speicher ist wieder vollständig, Bild samt Typ gleich", r.code === 0 && (await blobs()).length === 1102 && pic.data.equals(bild) && pic.typ === "image/png", r.out);
  check("Neueres im Speicher bleibt unberührt", JSON.parse((await read(user)).data).name === "Nach dem Verlust");
  run(["zurueck", "--in-den-speicher", `--stand=${zweiter}`, `--nur=${user}`, "--ueberschreiben"], ZIEL);
  check("Mit --ueberschreiben wird ersetzt", JSON.parse((await read(user)).data).name === "Neuer Name");

  check("Falscher Schlüssel öffnet nichts", run(["pruefen"], { SICHERUNG_SCHLUESSEL: "cd".repeat(32) }).code === 1);
  check("Speicher nicht erreichbar: kein neuer Stand", run(["sichern"], { SICHERUNG_TOKEN: "vercel_blob_rw_fremd_x" }).code === 1 && staende().length === 3);

  const passt = (t) => run(["verbindung"], { SICHERUNG_TOKEN: t });
  check("Schlüsselprüfung: richtig, abgelehnt, doppelt eingefügt, kein Schlüssel", passt(STORE).code === 0 && /lehnt diesen Schlüssel ab/.test(passt("vercel_blob_rw_fremd_x").out) && /zweimal/.test(passt(STORE + STORE).out) && passt("quatsch").code === 1);
  await put("tmax/x.json", "{}", { token: "vercel_blob_rw_altstore_x", access: "public", addRandomSuffix: false });
  check("Schlüsselprüfung: alter öffentlicher Speicher wird erkannt", /alten, öffentlichen/.test(passt("vercel_blob_rw_altstore_x").out));

  // Ein Stand von vor 40 Tagen verschwindet samt Inhalt. Der Name ist mitgeprüft, deshalb mit verstellter Uhr anlegen.
  const uhr = join(dir, "uhr.mjs");
  writeFileSync(uhr, "const D = Date, v = 40 * 864e5; globalThis.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() - v); } static now() { return D.now() - v; } };");
  const alt = join(dir, "alt"), ENV = { SICHERUNG_ORDNER: alt };
  await write("tmax/users/geloescht.json", JSON.stringify({ name: "gelöscht" }), "application/json");
  run(["sichern"], { ...ENV, NODE_OPTIONS: `--import=${uhr}` });
  const vorher = dateien(join(alt, "inhalte")).length;
  await del((await blobs("tmax/users/geloescht.json"))[0].url, { token: STORE });
  r = run(["sichern"], ENV);
  check("Nach 30 Tagen sind gelöschte Daten auch hier weg", /1 Stände über 30 Tage, 1 Inhalte/.test(r.out) && dateien(join(alt, "inhalte")).length === vorher - 1 && run(["pruefen"], ENV).code === 0, r.out);

  const [a, b] = dateien(join(alt, "inhalte"));
  renameSync(a, `${a}.x`); renameSync(b, a); renameSync(`${a}.x`, b);
  check("Vertauschte oder beschädigte Dateien fallen auf", run(["pruefen"], ENV).code === 1);
} finally {
  server.kill();
  rmSync(dir, { recursive: true, force: true });
}
process.exit(bad ? 1 : 0);
