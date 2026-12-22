#!/usr/bin/env node
/**
 * Umzug der Ablage von einem ÖFFENTLICHEN in einen PRIVATEN Vercel-Blob-Store (22.12.2026).
 *
 * Warum: Im öffentlichen Store ist jeder Datensatz ohne Anmeldung lesbar, wenn man Adresse und Pfad kennt
 * (belegt am Beispiel-Konto: tmax/users/<mail>.json, samt Name, E-Mail und Passwort-Hash).
 *
 * Was das Skript tut: liest jeden Eintrag des alten Stores, schreibt ihn unter demselben Pfad in den neuen,
 * und ersetzt in JSON-Datensätzen die alte öffentliche Adresse durch den geschützten Weg /api/files/….
 * Es löscht nichts. Zweimal laufen lassen schadet nicht.
 *
 * Aufruf (Schlüssel nur in der eigenen Konsole, nie ins Repo):
 *   ALT_TOKEN=<Schlüssel alter Store> NEU_TOKEN=<Schlüssel neuer, privater Store> node scripts/blob-auf-privat.mjs
 *   … mit PROBE=1 davor: nur zählen, nichts schreiben.
 *
 * Danach in Vercel: BLOB_READ_WRITE_TOKEN auf den neuen Store, SCHIFTA_BLOB_ACCESS=private, neu ausrollen,
 * App prüfen (Bilder, Anmeldung), erst dann den alten Store löschen.
 */
import { list, put } from "@vercel/blob";

const ALT = process.env.ALT_TOKEN, NEU = process.env.NEU_TOKEN, PROBE = process.env.PROBE === "1";
if (!ALT || (!NEU && !PROBE)) { console.error("ALT_TOKEN und NEU_TOKEN fehlen."); process.exit(1); }

let cursor, n = 0, json = 0, files = 0, rewritten = 0, failed = 0;
do {
  const page = await list({ token: ALT, cursor, limit: 500 });
  for (const b of page.blobs) {
    n += 1;
    try {
      const res = await fetch(`${b.url}?cb=${Date.now()}`);
      if (!res.ok) throw new Error(`Lesen ${res.status}`);
      const origin = new URL(b.url).origin;
      const isJson = b.pathname.endsWith(".json");
      let body, type = res.headers.get("content-type") || "application/octet-stream";
      if (isJson) {
        let text = await res.text();
        if (text.includes(origin)) { text = text.split(`${origin}/`).join("/api/files/"); rewritten += 1; }
        body = text; type = "application/json"; json += 1;
      } else { body = Buffer.from(await res.arrayBuffer()); files += 1; }
      if (!PROBE) await put(b.pathname, body, { token: NEU, access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: type, cacheControlMaxAge: 0 });
    } catch (e) { failed += 1; console.error("FEHLER", b.pathname, String(e).slice(0, 120)); }
    if (n % 200 === 0) console.log(`${n} Einträge …`);
  }
  cursor = page.hasMore ? page.cursor : undefined;
} while (cursor);
console.log(`${PROBE ? "Probe" : "Fertig"}: ${n} Einträge, davon ${json} Datensätze (${rewritten} mit umgeschriebener Adresse) und ${files} Dateien. Fehler: ${failed}.`);
process.exit(failed ? 1 : 0);
