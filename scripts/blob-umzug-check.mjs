/**
 * Prüft scripts/blob-auf-privat.mjs gegen die Attrappe: kopieren, umschreiben, Nachlauf, Löschen, Konflikt.
 * Aufruf: node scripts/blob-umzug-check.mjs
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), dir = mkdtempSync(join(tmpdir(), "umzug-"));
const PORT = "4597", ALT = "vercel_blob_rw_altstore_x", NEU = "vercel_blob_rw_neustore_x";
const server = spawn(process.execPath, [join(here, "blob-attrappe.mjs"), PORT], { stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r) => server.stdout.once("data", r));
process.env.BLOB_ATTRAPPE = `http://127.0.0.1:${PORT}`;
await import("./blob-attrappe.mjs");
const { del, get, list, put } = await import("@vercel/blob");

let bad = 0;
const check = (name, ok, more = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : ` ${more}`}`); if (!ok) bad += 1; };
const write = (token, path, value) => put(path, typeof value === "string" ? value : JSON.stringify(value), { token, access: token === ALT ? "public" : "private", addRandomSuffix: false, allowOverwrite: true });
const read = async (path) => {
  const { blobs } = await list({ token: NEU, prefix: path });
  const hit = blobs.find((b) => b.pathname === path);
  if (!hit) return null;
  return new Response((await get(hit.url, { token: NEU, access: "private" })).stream).text();
};
const run = (env = {}) => {
  const r = spawnSync(process.execPath, ["--import", join(here, "blob-attrappe.mjs"), join(here, "blob-auf-privat.mjs")], { encoding: "utf8", env: { ...process.env, ALT_TOKEN: ALT, NEU_TOKEN: NEU, MERK: join(dir, "merk.json"), ...env } });
  return { code: r.status, out: r.stdout + r.stderr };
};

try {
  const user = "tmax/users/a%40b.de.json", photo = "tmax/users/a%40b.de/avatar/1.png";
  const pic = await write(ALT, photo, "BILD");
  await write(ALT, user, { name: "A", avatarUrl: pic.url });
  for (const k of ["bleibt", "aendert", "konflikt", "altweg", "neuweg"]) await write(ALT, `tmax/t/${k}.json`, { k, n: 1 });
  for (let i = 0; i < 1100; i += 1) await write(ALT, `tmax/viele/${i}.json`, { i });

  let r = run({ PROBE: "1" });
  check("Probe schreibt nichts", r.code === 0 && !(await list({ token: NEU })).blobs.length, r.out);
  r = run();
  check("Kopie ohne Fehler, Stichprobe gleich, nichts offen", r.code === 0 && /1107 kopiert \(1 mit/.test(r.out) && /, 0 ohne Anmeldung/.test(r.out), r.out);
  check("Konto mit E-Mail im Pfad ist da, Bildadresse geschützt", JSON.parse(await read(user)).avatarUrl === "/api/files/tmax/users/a%2540b.de/avatar/1.png", await read(user));
  check("Bild gleich", (await read(photo)) === "BILD");

  await write(ALT, "tmax/t/aendert.json", { n: 2 });
  await write(ALT, "tmax/t/konflikt.json", { n: "alt" });
  await write(NEU, "tmax/t/konflikt.json", { n: "neu" });
  await write(NEU, "tmax/t/bleibt.json", { n: "neu" });
  await del((await list({ token: ALT, prefix: "tmax/t/altweg" })).blobs[0].url, { token: ALT });
  await del((await list({ token: NEU, prefix: "tmax/t/neuweg" })).blobs[0].url, { token: NEU });
  r = run();
  check("Nachlauf: spätere Änderung im alten Store kommt mit", JSON.parse(await read("tmax/t/aendert.json")).n === 2, r.out);
  check("Nachlauf: Neues wird nie überschrieben", JSON.parse(await read("tmax/t/bleibt.json")).n === "neu");
  check("Nachlauf: Konflikt gemeldet, neuer Stand bleibt", /KONFLIKT .*konflikt/.test(r.out) && JSON.parse(await read("tmax/t/konflikt.json")).n === "neu", r.out);
  check("Nachlauf: im alten Store Gelöschtes verschwindet", (await read("tmax/t/altweg.json")) === null);
  check("Nachlauf: im neuen Store Gelöschtes kommt nicht zurück", (await read("tmax/t/neuweg.json")) === null);
  check("Gleicher Store wird abgelehnt", run({ NEU_TOKEN: ALT }).code === 1);
} finally {
  server.kill();
  rmSync(dir, { recursive: true, force: true });
}
process.exit(bad ? 1 : 0);
