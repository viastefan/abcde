/**
 * Prüft scripts/sicherung.mjs mit Datenbank und Blob-Attrappe: sichern, nur Neues, zurückholen, Umzug eines alten Stands.
 * Nur gegen eine leere Probe-Datenbank auf diesem Rechner: PROBE_DATENBANK=postgres://…@localhost/… node scripts/sicherung-datenbank-check.mjs
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const url = process.env.PROBE_DATENBANK || "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url)) { console.error("PROBE_DATENBANK fehlt oder liegt nicht auf diesem Rechner."); process.exit(1); }
const db = postgres(url, { ssl: false, onnotice: () => undefined });
await db.unsafe(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "speicher-datenbank.sql"), "utf8"));
if ((await db`select 1 from stundello.records limit 1`).length) { console.error("Die Probe-Datenbank ist nicht leer."); process.exit(1); }

const here = dirname(fileURLToPath(import.meta.url)), dir = mkdtempSync(join(tmpdir(), "sicherung-db-"));
const PORT = "4597", STORE = "vercel_blob_rw_neustore_x";
const server = spawn(process.execPath, [join(here, "blob-attrappe.mjs"), PORT], { stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r) => server.stdout.once("data", r));
process.env.BLOB_ATTRAPPE = `http://127.0.0.1:${PORT}`;
await import("./blob-attrappe.mjs");
const { del, list, put } = await import("@vercel/blob");

let bad = 0;
const check = (name, ok, more = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : ` ${more}`}`); if (!ok) bad += 1; };
const run = (args, env = {}) => {
  const r = spawnSync(process.execPath, ["--import", join(here, "blob-attrappe.mjs"), join(here, "sicherung.mjs"), ...args], { encoding: "utf8", env: { ...process.env, SICHERUNG_TOKEN: STORE, SICHERUNG_DATENBANK: url, SICHERUNG_SCHLUESSEL: "ab".repeat(32), SICHERUNG_ORDNER: join(dir, "ablage"), ...env } });
  return { code: r.status, out: r.stdout + r.stderr };
};
const datei = (p, v, contentType) => put(p, v, { token: STORE, access: "private", addRandomSuffix: false, allowOverwrite: true, contentType });
const pause = () => new Promise((r) => setTimeout(r, 1100));
const ZIEL = { ZIEL_TOKEN: STORE, ZIEL_DATENBANK: url };
const user = "tmax/users/a%40b.de.json", photo = "tmax/users/a%40b.de/avatar/1.png", bild = Buffer.from([137, 80, 0, 255, 10, 13]);
const wert = async (p) => (await db`select raw from stundello.records where path = ${p}`)[0]?.raw;
const zahl = async () => (await db`select count(*)::int as n from stundello.records`)[0].n;

try {
  // Alter Stand nur aus dem Blob, wie vor dem Umzug.
  await datei(user, '{"name":"Alt ä"}', "application/json");
  await datei(photo, bild, "image/png");
  let r = run(["sichern"], { SICHERUNG_DATENBANK: "" });
  check("Ohne Datenbank wie bisher", r.code === 0 && /2 Einträge, davon 2 neu/.test(r.out), r.out);
  r = run(["zurueck", "--in-den-speicher"], ZIEL);
  check("Alter Stand zieht in die Datenbank um, Datei wird vermerkt", r.code === 0 && await wert(user) === '{"name":"Alt ä"}' && await wert(photo) === null, r.out);

  for (let i = 0; i < 450; i += 1) await db`insert into stundello.records (path, raw) values (${`tmax/viele/${i}.json`}, ${JSON.stringify({ i })})`;
  await db`update stundello.records set raw = '{"name":"Neu"}', updated_at = now() where path = ${user}`;
  await pause();
  r = run(["sichern"]);
  check("Sicherung aus der Datenbank samt Datei", r.code === 0 && /452 Einträge/.test(r.out), r.out);
  await db`update stundello.records set raw = '{"i":"x"}', updated_at = now() where path = 'tmax/viele/7.json'`;
  await pause();
  r = run(["sichern"]);
  check("Danach nur das Geänderte", /452 Einträge, davon 1 neu/.test(r.out), r.out);

  const nach = join(dir, "ziel");
  r = run(["zurueck", `--nach=${nach}`]);
  check("Zurück in einen Ordner: Datenbank gilt, nicht der alte Blob", r.code === 0 && readFileSync(join(nach, user), "utf8") === '{"name":"Neu"}' && readFileSync(join(nach, photo)).equals(bild) && readdirSync(join(nach, "tmax/viele")).length === 450, r.out);

  await db`delete from stundello.records where path <> ${user}`;
  await db`update stundello.records set raw = '{"name":"Später"}' where path = ${user}`;
  await del((await list({ token: STORE })).blobs.map((b) => b.url), { token: STORE });
  check("Zurück nur mit Ziel-Datenbank", run(["zurueck", "--in-den-speicher"], { ZIEL_TOKEN: STORE }).code === 1 && await zahl() === 1);
  r = run(["zurueck", "--in-den-speicher", "--probe"], ZIEL);
  check("Probe schreibt nichts", r.code === 0 && /451 zu schreiben/.test(r.out) && await zahl() === 1, r.out);
  r = run(["zurueck", "--in-den-speicher"], ZIEL);
  check("Alles wieder da, Neueres bleibt", r.code === 0 && await zahl() === 452 && await wert(user) === '{"name":"Später"}' && await wert("tmax/viele/7.json") === '{"i":"x"}' && (await list({ token: STORE })).blobs.length === 1, r.out);
  run(["zurueck", "--in-den-speicher", `--nur=${user}`, "--ueberschreiben"], ZIEL);
  check("Mit --ueberschreiben wird ersetzt", await wert(user) === '{"name":"Neu"}');
  const zugang = { SICHERUNG_DATENBANK: url.replace(/\/\/[^@]*@/, "//stundello_sicherung@"), SICHERUNG_DATENBANK_PASSWORT: "cd".repeat(32) };
  r = run(["datenbank"], zugang);
  check("Zugang fehlt noch: klare Meldung", r.code === 1 && /kennt den Zugang der Sicherung noch nicht/.test(r.out), r.out);
  const sql = run(["zugang-sql"], zugang).out;
  await db.unsafe(sql); await db.unsafe(sql);
  check("Eigener Zugang angelegt, Passwort steht nicht im Befehl", /Dort liegen 452/.test(run(["datenbank"], zugang).out) && !sql.includes(zugang.SICHERUNG_DATENBANK_PASSWORT) && run(["datenbank"], { ...zugang, SICHERUNG_DATENBANK_PASSWORT: "ef".repeat(32) }).code === 1, sql);
  r = run(["sichern"], { ...zugang, SICHERUNG_ORDNER: join(dir, "zugang") });
  check("Sichern mit dem eigenen Zugang", r.code === 0 && /452 Einträge/.test(r.out), r.out);
  const leser = postgres(zugang.SICHERUNG_DATENBANK, { password: zugang.SICHERUNG_DATENBANK_PASSWORT, ssl: false, max: 1 });
  const verboten = await Promise.all(["insert into stundello.records (path) values ('x')", "update stundello.records set raw = 'x'", "delete from stundello.records"].map((q) => leser.unsafe(q).then(() => false, (e) => e.code === "42501")));
  await leser.end();
  check("Der Zugang kann nichts ändern", verboten.every(Boolean) && await zahl() === 452);
  r = run(["sichern"], { SICHERUNG_DATENBANK: url.replace(/@(localhost|127\.0\.0\.1)(:\d+)?/, "@127.0.0.1:1") });
  check("Datenbank nicht erreichbar: kein Stand", r.code === 1 && readdirSync(join(dir, "ablage", "staende")).length === 3, r.out);
} finally {
  await db`delete from stundello.records`;
  await db.unsafe("do $x$ begin if exists (select 1 from pg_roles where rolname = 'stundello_sicherung') then drop owned by stundello_sicherung; drop role stundello_sicherung; end if; end $x$");
  await db.end(); server.kill(); rmSync(dir, { recursive: true, force: true });
}
console.log(bad ? `${bad} Fehler` : "Alles bestanden");
process.exitCode = bad ? 1 : 0;
