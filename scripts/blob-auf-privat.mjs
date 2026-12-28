#!/usr/bin/env node
/**
 * Umzug der Ablage von einem ÖFFENTLICHEN in einen PRIVATEN Vercel-Blob-Store.
 * Anleitung für den ganzen Ablauf: docs/speicher-umzug.md
 *
 * Warum: Im öffentlichen Store ist jeder Datensatz ohne Anmeldung lesbar, wenn man Adresse und Pfad kennt
 * (belegt am Beispiel-Konto: tmax/users/<mail>.json, samt Name, E-Mail und Passwort-Hash).
 *
 * Der alte Store wird nur gelesen, nie verändert. In JSON-Datensätzen wird die alte öffentliche Adresse durch
 * den geschützten Weg /api/files/… ersetzt.
 *
 * Aufruf (Schlüssel nur in der eigenen Konsole, nie ins Repo):
 *   ALT_TOKEN=… NEU_TOKEN=… PROBE=1 node scripts/blob-auf-privat.mjs   zählt nur, schreibt nichts
 *   ALT_TOKEN=… NEU_TOKEN=… node scripts/blob-auf-privat.mjs           kopiert und prüft
 *
 * Beliebig oft wiederholbar, auch NACH dem Umschalten (Nachlauf): Das Merkblatt (MERK, Standard
 * ~/stundello-umzug.json) hält fest, was kopiert wurde. Damit erkennt der nächste Lauf je Eintrag:
 *   im alten Store geändert, im neuen unberührt  → noch einmal kopieren
 *   im neuen Store geändert                      → bleibt; auch alt geändert → wird als KONFLIKT gemeldet
 *   im alten Store gelöscht, im neuen unberührt  → im neuen löschen (sonst kämen gelöschte Konten zurück)
 *   im neuen Store gelöscht                      → bleibt gelöscht
 * Das Merkblatt enthält Pfade mit E-Mail-Adressen: nach dem Umzug löschen.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { del, get, list, put } from "@vercel/blob";

const ALT = process.env.ALT_TOKEN?.trim(), NEU = process.env.NEU_TOKEN?.trim(), PROBE = process.env.PROBE === "1";
const MERK = process.env.MERK || join(homedir(), "stundello-umzug.json");
const storeOf = (t) => t.split("_")[3]?.toLowerCase();
const stop = (text) => { console.error(text); process.exit(1); };
if (!ALT || !NEU) stop("ALT_TOKEN und NEU_TOKEN fehlen.");
if (!storeOf(ALT) || !storeOf(NEU)) stop("Das sind keine Blob-Schlüssel (sie beginnen mit vercel_blob_rw_).");
if (storeOf(ALT) === storeOf(NEU)) stop("Beide Schlüssel gehören zum selben Store.");

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function again(fn) {
  for (let i = 0; ; i += 1) {
    try { return await fn(AbortSignal.timeout(60_000)); } catch (e) { if (i >= 4) throw e; await wait(500 * 2 ** i); }
  }
}
async function all(token) {
  const out = new Map();
  let cursor;
  do {
    const page = await again((abortSignal) => list({ token, cursor, limit: 1000, abortSignal }));
    for (const b of page.blobs) out.set(b.pathname, { url: b.url, size: b.size, stamp: `${b.uploadedAt.getTime()}-${b.etag || b.size}`, time: b.uploadedAt.getTime() });
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return out;
}
async function eachOf(items, fn, wide = 8) {
  const queue = [...items];
  await Promise.all(Array.from({ length: wide }, async () => { while (queue.length) await fn(queue.shift()); }));
}
/** Inhalt aus dem alten Store, Adressen in Datensätzen schon umgeschrieben. */
async function content(path, b) {
  const res = await again(async (signal) => {
    const r = await fetch(`${b.url}?cb=${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, { cache: "no-store", signal });
    if (r.status !== 404 && !r.ok) throw new Error(`Lesen ${r.status}`);
    return { ok: r.ok, type: r.headers.get("content-type"), data: Buffer.from(await r.arrayBuffer()) };
  });
  if (!res.ok) return null; // seit dem Auflisten gelöscht
  if (!path.endsWith(".json")) return { data: res.data, type: res.type || "application/octet-stream", rewritten: false };
  const origin = `${new URL(b.url).origin}/`;
  const text = res.data.toString("utf8");
  return { data: Buffer.from(text.split(origin).join("/api/files/")), type: "application/json", rewritten: text.includes(origin) };
}

const merk = existsSync(MERK) ? JSON.parse(readFileSync(MERK, "utf8")) : { alt: storeOf(ALT), neu: storeOf(NEU), done: {} };
if (merk.alt !== storeOf(ALT) || merk.neu !== storeOf(NEU)) stop(`Das Merkblatt ${MERK} gehört zu anderen Stores.`);
const save = () => { if (PROBE) return; writeFileSync(`${MERK}.tmp`, JSON.stringify(merk), { mode: 0o600 }); renameSync(`${MERK}.tmp`, MERK); };

const [old, fresh] = await Promise.all([all(ALT), all(NEU)]);
console.log(`Alter Store: ${old.size} Einträge. Neuer Store: ${fresh.size} Einträge.`);

const todo = [], conflicts = [], remove = [];
let same = 0;
for (const [path, b] of old) {
  const was = merk.done[path], now = fresh.get(path);
  if (!now) { if (was) same += 1; else todo.push(path); continue; }
  const oldChanged = !was || was.alt !== b.stamp, newChanged = !was || was.neu !== now.stamp;
  if (!oldChanged) same += 1;
  // Ohne Merkblatt-Eintrag (abgebrochener Lauf, verlorenes Merkblatt) entscheidet die Zeit.
  else if (!was) { if (b.time > now.time) todo.push(path); else same += 1; }
  else if (newChanged) conflicts.push(path);
  else todo.push(path);
}
for (const [path, was] of Object.entries(merk.done)) if (!old.has(path) && fresh.get(path)?.stamp === was.neu) remove.push(path);

console.log(`Zu kopieren: ${todo.length}. Unverändert: ${same}. Zu löschen: ${remove.length}. Konflikte: ${conflicts.length}.`);
for (const p of conflicts) console.log(`KONFLIKT (neuer Store bleibt) ${p}`);
if (PROBE) { console.log("Probe: nichts geschrieben."); process.exit(0); }

let n = 0, rewritten = 0, failed = 0;
const sums = new Map();
await eachOf(todo, async (path) => {
  try {
    const b = old.get(path), c = await content(path, b);
    if (!c) return;
    await again((abortSignal) => put(path, c.data, { token: NEU, access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: c.type, abortSignal, ...(path.endsWith(".json") ? { cacheControlMaxAge: 0 } : {}) }));
    if (c.rewritten) rewritten += 1;
    sums.set(path, b.stamp);
  } catch (e) { failed += 1; console.error("FEHLER", path, String(e).slice(0, 160)); }
  n += 1;
  if (n % 200 === 0) console.log(`${n} von ${todo.length} …`);
});
for (const path of remove) {
  try { await again((abortSignal) => del(fresh.get(path).url, { token: NEU, abortSignal })); delete merk.done[path]; } catch (e) { failed += 1; console.error("FEHLER beim Löschen", path, String(e).slice(0, 160)); }
}

// Stand des neuen Stores nach dem Kopieren festhalten, dann Stichprobe Byte für Byte vergleichen.
const after = await all(NEU);
for (const [path, stamp] of sums) {
  if (after.has(path)) merk.done[path] = { alt: stamp, neu: after.get(path).stamp };
  else { failed += 1; console.error("FEHLT im neuen Store", path); }
}
save();

const mail = [...sums.keys()].filter((p) => p.includes("%")), rest = [...sums.keys()].filter((p) => !p.includes("%"));
const sample = [...mail.slice(0, 25), ...rest.filter((p) => !p.endsWith(".json")).slice(0, 25), ...rest.filter((p) => p.endsWith(".json")).slice(0, 25)];
let good = 0, open = 0;
await eachOf(sample, async (path) => {
  try {
    const url = after.get(path)?.url;
    if (!url) return;
    const got = await again((abortSignal) => get(url, { token: NEU, access: "private", useCache: false, abortSignal }));
    const data = got?.stream ? Buffer.from(await new Response(got.stream).arrayBuffer()) : null;
    const want = await content(path, old.get(path));
    if (data && want && data.equals(want.data)) good += 1;
    else if (want) console.error("ABWEICHUNG (oder gerade geändert)", path);
    if ((await fetch(url)).ok) { open += 1; console.error("OHNE ANMELDUNG LESBAR", path); }
  } catch (e) { failed += 1; console.error("FEHLER beim Prüfen", path, String(e).slice(0, 160)); }
}, 4);

console.log(`Fertig: ${sums.size} kopiert (${rewritten} mit umgeschriebener Adresse), ${remove.length} gelöscht, ${conflicts.length} Konflikte, ${failed} Fehler.`);
if (sample.length) console.log(`Stichprobe: ${good} von ${sample.length} gleich, ${open} ohne Anmeldung lesbar.`);
console.log(`Merkblatt: ${MERK}`);
process.exit(failed || open || good < sample.length ? 1 : 0);
