/**
 * Daten-Schicht (Bündel 7 — Backend-Ausbau): drei gleichwertige Adapter
 * hinter derselben Schnittstelle (putJson/getJson/listJson/deleteJson/
 * putFile) plus einer transaktionalen Schreib-Funktion (updateJson).
 *
 *   memory — Server-Speicher (flüchtig, lokale Entwicklung/Vorschau)
 *   blob   — Vercel Blob (dauerhaft, produktiv auf Vercel)
 *   postgres — Datenbank (seit 28.12.2026 vorgesehen für live, siehe docs/speicher-datenbank.md):
 *            alle Datensätze in EINER Tabelle, Dateien (Fotos, PDFs) bleiben im Blob
 *   file   — lokale JSON-Dateien (dauerhaft, Selbst-Hosting + Tests;
 *            Verzeichnis über SCHIFTA_DATA_DIR, Standard: ./.data)
 *
 * Der Wechsel ist EINE Env-Variable: SCHIFTA_DATA_BACKEND=memory|blob|file|postgres.
 * Ohne Angabe gilt automatisch: blob, sobald ein BLOB_READ_WRITE_TOKEN
 * gesetzt ist, sonst memory. Erzwingt man blob ohne Token, startet die App
 * nicht mit falschen Versprechen, sondern fällt sichtbar auf memory zurück
 * (storeStatus() zeigt den ehrlichen Ist-Zustand für den Admin-Bereich).
 *
 * Versionierung/Konkurrenz: Jeder Datensatz (Objekt) trägt intern die
 * Felder `_v` (Zähler) und `_updatedAt`; sie werden beim Lesen entfernt
 * und sind für Aufrufer unsichtbar. updateJson() führt ein
 * Lesen→Ändern→Schreiben unter einer pfadweisen Sperre (pro Instanz)
 * aus und prüft vor dem Schreiben die Version erneut — hat eine andere
 * Instanz dazwischen geschrieben, wird die Änderung auf dem frischen
 * Stand erneut angewendet (bis zu 6 Versuche). So gehen bei parallelen
 * Zugriffen keine Updates verloren, soweit die Plattform es hergibt
 * (Vercel Blob kennt keine echten Transaktionen — Restrisiko bei
 * exakt gleichzeitigem Schreiben mehrerer Instanzen auf denselben
 * Datensatz bleibt bestehen und ist hier ehrlich benannt).
 * Bestands-Datensätze ohne `_v` erhalten ihre Version lazy beim ersten
 * Schreibzugriff bzw. gesammelt über migrateRecordVersions() (Job-Lauf).
 */
import { BlobNotFoundError, del, get, list, put } from "@vercel/blob";
import { databaseUrl, dbContents, dbDelete, dbGet, dbKind, dbMarkFile, dbPaths, dbPut, dbSwap } from "./store-db";

export type DataBackend = "memory" | "blob" | "file" | "postgres";

/**
 * Schlüssel der Blob-Ablage. SCHIFTA_BLOB_PRIVATE_TOKEN (privater Store) gilt vor BLOB_READ_WRITE_TOKEN und
 * schaltet zugleich auf privaten Zugriff: ein Schalter, Entfernen führt zurück. Er wird bei jedem Aufruf
 * mitgegeben (PRIVAT_READ_WRITE_TOKEN legt Vercel an, wenn der Store mit dem Präfix PRIVAT verbunden wird), sonst nähme der Blob-Baustein die BLOB_STORE_ID, die Vercel beim Verbinden eines Stores setzt.
 */
const privateToken = () => process.env.SCHIFTA_BLOB_PRIVATE_TOKEN?.trim() || process.env.PRIVAT_READ_WRITE_TOKEN?.trim() || undefined;
const blobToken = () => privateToken() || process.env.BLOB_READ_WRITE_TOKEN;
const blobConfigured = () => Boolean(blobToken());

function forcedBackend(): DataBackend | null {
  const v = (process.env.SCHIFTA_DATA_BACKEND || "").toLowerCase();
  return v === "memory" || v === "blob" || v === "file" || v === "postgres" ? v : null;
}

/** Welcher Adapter läuft wirklich (nach Fallback-Regeln)? */
export function activeBackend(): DataBackend {
  const forced = forcedBackend();
  if (forced === "memory") return "memory";
  if (forced === "file") return "file";
  // Ausdrücklich verlangt, aber ohne Adresse: lieber ein klarer Fehler als still in einen anderen Speicher schreiben.
  if (forced === "postgres") {
    if (!databaseUrl()) throw new Error("SCHIFTA_DATA_BACKEND=postgres braucht STUNDELLO_DATABASE_URL.");
    return "postgres";
  }
  if (forced === "blob" && blobConfigured()) return "blob";
  return blobConfigured() ? "blob" : "memory";
}

/** Ehrlicher Status für Diagnose/Admin — keine Werte, nur Modi. */
export function storeStatus(): {
  backend: DataBackend;
  forced: DataBackend | null;
  blobConfigured: boolean;
  durable: boolean;
} {
  const backend = activeBackend();
  return {
    backend,
    forced: forcedBackend(),
    blobConfigured: blobConfigured(),
    durable: backend !== "memory",
  };
}

/** Liegen Dateien (Fotos, PDFs) im Blob? Gilt auch, wenn die Datensätze in der Datenbank stehen. */
export const filesInBlob = () => activeBackend() === "blob" || (activeBackend() === "postgres" && blobConfigured());

/**
 * Zugriffsart der Blob-Ablage (Sicherheits-Runde, 13.12.2026).
 * „public" (Bestand) legt jeden Datensatz unter einer festen Adresse in
 * einem ÖFFENTLICHEN Blob-Store ab — wer die Store-Adresse und einen
 * Pfad kennt (z. B. tmax/users/<mail>.json), kann ihn ohne Login lesen.
 * „private" (SCHIFTA_BLOB_PRIVATE_TOKEN gesetzt, Schlüssel eines PRIVATEN
 * Blob-Stores; Ablauf: docs/speicher-umzug.md) liest und schreibt nur noch mit dem Server-
 * Schlüssel; Dateien kommen dann ausschließlich über /api/files.
 */
export function blobAccess(): "public" | "private" {
  if (privateToken()) return "private";
  return (process.env.SCHIFTA_BLOB_ACCESS || "").toLowerCase() === "private" ? "private" : "public";
}

/** Datei/Datensatz aus Blob über den Server-Schlüssel lesen (beide Zugriffsarten). */
export async function readBlobFile(path: string): Promise<{ data: Buffer; contentType: string } | null> {
  if (!filesInBlob()) return null;
  return readBlob(path).catch(() => null);
}

/**
 * „Gibt es nicht" und „gerade nicht lesbar" sind zweierlei (16.12.2026): Ein
 * Aussetzer des Speichers kam vorher als leer zurück. Dann galt ein Konto als
 * gelöscht (abgemeldet), und wer einen Datensatz ändert, hätte einen leeren
 * darüber geschrieben. Jetzt: dreimal versuchen, danach ein echter Fehler.
 */
const pauseMs = (ms: number) => new Promise((r) => setTimeout(r, ms));
/**
 * Zeitlimit für JEDEN Zugriff (26.12.2026): Bis dahin hatte nur das Lesen des Inhalts eines. Hing das
 * Auflisten, Schreiben oder Löschen, stand die ganze Anfrage still, bis Vercel sie nach 300 Sekunden
 * abbrach (25 Fälle in 10 Tagen: /api/chat, /api/company, /api/game/me, /api/jobs/run …). Eine gesunde
 * Antwort braucht weit unter einer Sekunde, deshalb der erste Versuch kurz und die weiteren länger.
 */
const PATIENCE = { read: [5_000, 8_000, 12_000], write: [12_000, 15_000, 20_000], file: [40_000, 60_000, 60_000] } as const;
async function patiently<T>(read: (signal: AbortSignal) => Promise<T>, kind: keyof typeof PATIENCE = "read"): Promise<T> {
  for (let i = 0; ; i += 1) {
    try {
      // Eigener Abbruch statt AbortSignal.timeout(): Der Blob-Baustein bricht nur bei „AbortError" ab. Einen „TimeoutError"
      // hält er für ein Netzproblem und versucht es bis zu zehnmal mit wachsender Pause weiter (nachgestellt, 26.12.2026).
      const stop = new AbortController();
      const clock = setTimeout(() => stop.abort(), PATIENCE[kind][i]);
      try {
        return await read(stop.signal);
      } finally {
        clearTimeout(clock);
      }
    } catch (e) {
      if (i >= 2) throw e;
      await pauseMs(i ? 400 : 120);
    }
  }
}

async function readBlob(path: string): Promise<{ data: Buffer; contentType: string } | null> {
  // Immer über die Adresse aus der Ablage: get() setzt einen Pfad unkodiert ein, aus „a%40b.de" würde „a@b.de"
  // und jeder Datensatz mit E-Mail im Pfad (alle Konten) gälte als nicht vorhanden.
  const hit = await blobHit(path);
  if (!hit) return null;
  return patiently(async (abortSignal) => {
    const res = await get(hit.url, { access: blobAccess(), token: blobToken(), useCache: false, abortSignal }).catch((e: unknown) => {
      if (e instanceof BlobNotFoundError) return null;
      throw e;
    });
    if (!res) return null;
    if (res.statusCode !== 200 || !res.stream) throw new Error(`Speicher antwortet mit ${res.statusCode}.`);
    const buf = Buffer.from(await new Response(res.stream).arrayBuffer());
    return { data: buf, contentType: res.blob.contentType || "application/octet-stream" };
  }, path.endsWith(".json") ? "read" : "file");
}

/* ── Roh-Schicht (Strings) je Adapter ──────────────────────────────────── */

type RawAdapter = {
  getRaw(path: string): Promise<string | null>;
  putRaw(path: string, raw: string): Promise<void>;
  deleteRaw(path: string): Promise<void>;
  listPaths(prefix: string): Promise<string[]>;
  putFile(path: string, data: Buffer, contentType: string): Promise<string | null>;
  /** Alle Inhalte unter einem Präfix in EINEM Zugriff (nur Datenbank). */
  listRaw?(prefix: string): Promise<string[]>;
  /** Nur schreiben, wenn der Stand noch `before` ist (nur Datenbank): echtes Entweder-oder statt zweimal lesen. */
  swapRaw?(path: string, before: string | null, raw: string): Promise<boolean>;
};

/* ── Adapter: Server-Speicher ──────────────────────────────────────────── */

const memoryMap = new Map<string, string>();

const memoryRaw: RawAdapter = {
  async getRaw(path) {
    return memoryMap.get(path) ?? null;
  },
  async putRaw(path, raw) {
    memoryMap.set(path, raw);
  },
  async deleteRaw(path) {
    memoryMap.delete(path);
  },
  async listPaths(prefix) {
    return [...memoryMap.keys()].filter((k) => k.startsWith(prefix));
  },
  async putFile() {
    return null; // Aufrufer fällt auf eine Data-URL im Datensatz zurück
  },
};

/* ── Adapter: lokale Dateien (atomar über tmp + rename) ────────────────── */

function fileDir(): string {
  return process.env.SCHIFTA_DATA_DIR || `${process.cwd()}/.data`;
}

function safeFilePath(path: string): string | null {
  const clean = path.replace(/\\/g, "/");
  if (clean.split("/").some((seg) => seg === ".." || seg === "")) return null;
  return `${fileDir()}/${clean}`;
}

const fileRaw: RawAdapter = {
  async getRaw(path) {
    const full = safeFilePath(path);
    if (!full) return null;
    try {
      const fs = await import(/* webpackIgnore: true */ "fs/promises");
      return await fs.readFile(full, "utf8");
    } catch (e) {
      // Nicht da ist etwas anderes als „gerade nicht lesbar" (sonst gälte jemand als abgemeldet, A2).
      const code = (e as { code?: string }).code;
      if (code === "ENOENT" || code === "ENOTDIR") return null;
      throw e;
    }
  },
  async putRaw(path, raw) {
    const full = safeFilePath(path);
    if (!full) throw new Error(`Ungültiger Datenpfad: ${path}`);
    const fs = await import(/* webpackIgnore: true */ "fs/promises");
    const nodePath = await import(/* webpackIgnore: true */ "path");
    await fs.mkdir(nodePath.dirname(full), { recursive: true });
    const tmp = `${full}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 9)}`;
    await fs.writeFile(tmp, raw, "utf8");
    await fs.rename(tmp, full);
  },
  async deleteRaw(path) {
    const full = safeFilePath(path);
    if (!full) return;
    try {
      const fs = await import(/* webpackIgnore: true */ "fs/promises");
      await fs.unlink(full);
    } catch {
      /* nicht vorhanden — ok */
    }
  },
  async listPaths(prefix) {
    const fs = await import(/* webpackIgnore: true */ "fs/promises");
    const base = fileDir();
    const out: string[] = [];
    async function walk(dir: string): Promise<void> {
      let entries: import("fs").Dirent[];
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        const full = `${dir}/${e.name}`;
        if (e.isDirectory()) await walk(full);
        else if (e.isFile() && !e.name.includes(".tmp-")) {
          const rel = full.slice(base.length + 1);
          if (rel.startsWith(prefix)) out.push(rel);
        }
      }
    }
    await walk(base);
    return out.sort();
  },
  async putFile(path, data) {
    const full = safeFilePath(path);
    if (!full) return null;
    const fs = await import(/* webpackIgnore: true */ "fs/promises");
    const nodePath = await import(/* webpackIgnore: true */ "path");
    await fs.mkdir(nodePath.dirname(full), { recursive: true });
    const tmp = `${full}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 9)}`;
    await fs.writeFile(tmp, data);
    await fs.rename(tmp, full);
    // BUG-FIX (12.12.2026): Vorher kam hier eine file://-URL zurück,
    // die KEIN Browser laden kann — Profilbilder/Fotos waren im
    // File-Backend (lokaler Betrieb) kaputt (Broken-Image in der
    // Kopfzeile). Jetzt liefert der Adapter eine app-eigene
    // Ausspiel-URL (/api/files/…, login-geschützt); die Segmente
    // werden kodiert, damit die Route den exakten Pfad zurückbekommt.
    return `/api/files/${path.split("/").map(encodeURIComponent).join("/")}`;
  },
};

/* ── Adapter: Vercel Blob (ein JSON-Objekt pro Datensatz) ──────────────── */

async function fetchText(url: string): Promise<string | null> {
  return patiently(async (signal) => {
    const res = await fetch(url, { cache: "no-store", signal });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Speicher antwortet mit ${res.status}.`);
    return res.text();
  });
}

/** URL-Zuordnung je Pfad im Prozess merken (Performance, 23:56 Uhr):
    Die Blob-URL eines festen Pfads ändert sich nie (addRandomSuffix
    ist aus) — das spart den list()-Roundtrip bei JEDEM Lesezugriff.
    Der INHALT wird weiterhin frisch per Cache-Buster gelesen, es gibt
    also keine veralteten Daten, nur eine bekannte Adresse. */
const blobUrlCache = new Map<string, string>();

async function blobHit(path: string): Promise<{ url: string } | null> {
  const cached = blobUrlCache.get(path);
  if (cached) return { url: cached };
  const { blobs } = await patiently((abortSignal) => list({ prefix: path, limit: 1, token: blobToken(), abortSignal }));
  const hit = blobs.find((b) => b.pathname === path) || null;
  if (hit) blobUrlCache.set(path, hit.url);
  return hit;
}

const blobRaw: RawAdapter = {
  async getRaw(path) {
    if (blobAccess() === "private") {
      const file = await readBlob(path);
      return file ? file.data.toString("utf8") : null;
    }
    const hit = await blobHit(path);
    if (!hit) return null;
    // Cache-Buster gegen die Blob-CDN (BUG-FIX 11.12.2026, Stefan:
    // „Code-Eingabe meldet immer Fehler"): Die öffentliche Blob-URL wird
    // über ein CDN ausgeliefert und lieferte nach dem Überschreiben
    // desselben Pfads noch Sekunden den ALTEN Stand aus (nachgewiesen:
    // OTP-Versuchs-Zähler sprang live zurück). Dadurch passte der
    // gespeicherte Code-Hash nicht zum neuesten Code aus der Mail —
    // Verify las den Vorgänger-Datensatz. Ein eindeutiger Query-Parameter
    // je Lesevorgang umgeht den Edge-Cache und liest den echten Stand.
    const sep = hit.url.includes("?") ? "&" : "?";
    return fetchText(`${hit.url}${sep}cb=${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
  },
  async putRaw(path, raw) {
    const blob = await patiently((abortSignal) => put(path, raw, {
      abortSignal,
      token: blobToken(),
      access: blobAccess(),
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
      // P0-FIX Code-Login (Stefan, 23:23 Uhr — „Code immer abgelaufen"):
      // Ohne diese Angabe cached die Blob-CDN öffentliche Objekte bis zu
      // einem Jahr; nach dem Überschreiben desselben Pfads lieferten
      // Edge-Knoten weiter den ALTEN Datensatz aus — Verify las einen
      // längst abgelaufenen OTP-Stand und löschte obendrein den frischen.
      // cacheControlMaxAge 0 = jede Auslieferung wird revalidiert, Lese-
      // vorgänge sehen immer den echten, aktuellen Stand.
      cacheControlMaxAge: 0,
    }), "write");
    if (blob?.url) blobUrlCache.set(path, blob.url);
  },
  async deleteRaw(path) {
    const hit = await blobHit(path);
    if (hit) await patiently((abortSignal) => del(hit.url, { token: blobToken(), abortSignal }), "write");
    blobUrlCache.delete(path);
  },
  async listPaths(prefix) {
    // Alle Seiten lesen (Sicherheits-Prüfung, 13.12.2026): Ohne Cursor
    // brach die Liste still nach 1.000 Einträgen ab — ab dann fehlten
    // Nutzer, Firmen und Aufgaben in jeder Auswertung.
    const out: string[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 50; page += 1) {
      const res = await patiently((abortSignal) => list({ prefix, limit: 1000, cursor, token: blobToken(), abortSignal }));
      for (const b of res.blobs) {
        blobUrlCache.set(b.pathname, b.url);
        out.push(b.pathname);
      }
      if (!res.hasMore || !res.cursor) break;
      cursor = res.cursor;
    }
    return out;
  },
  async putFile(path, data, contentType) {
    const blob = await patiently((abortSignal) => put(path, data, {
      abortSignal,
      token: blobToken(),
      access: blobAccess(),
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType,
    }), "file");
    if (blob?.url) blobUrlCache.set(path, blob.url);
    // Privat: nie die Speicher-Adresse herausgeben, nur die login-
    // geschützte Ausspiel-Route.
    if (blobAccess() === "private") {
      return `/api/files/${path.split("/").map(encodeURIComponent).join("/")}`;
    }
    return blob.url;
  },
};

/* ── Adapter: Datenbank (Datensätze in einer Tabelle, Dateien weiter im Blob) ──
   Eine Datei steht zusätzlich als Zeile ohne Inhalt (raw = NULL) in der Tabelle. So finden Auskunft,
   Konto löschen und das Leeren der Demo-Räume sie weiter über denselben Pfad. */

const postgresRaw: RawAdapter = {
  getRaw: dbGet,
  putRaw: dbPut,
  listPaths: dbPaths,
  listRaw: dbContents,
  swapRaw: dbSwap,
  async deleteRaw(path) {
    if ((await dbKind(path)) === "file" && blobConfigured()) await blobRaw.deleteRaw(path);
    await dbDelete(path);
  },
  async putFile(path, data, contentType) {
    if (!blobConfigured()) return null; // Aufrufer legt die Datei als Data-URL in den Datensatz
    await dbMarkFile(path);
    return blobRaw.putFile(path, data, contentType);
  },
};

function rawAdapter(): RawAdapter {
  const backend = activeBackend();
  if (backend === "postgres") return postgresRaw;
  return backend === "blob" ? blobRaw : backend === "file" ? fileRaw : memoryRaw;
}

/* ── Versionierung (intern: `_v` + `_updatedAt`, lesend entfernt) ──────── */

type Versioned = Record<string, unknown> & { _v?: number; _updatedAt?: string };

function isPlainRecord(value: unknown): value is Versioned {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stripMeta<T>(value: T): T {
  if (!isPlainRecord(value)) return value;
  const { _v: _ignoredV, _updatedAt: _ignoredAt, ...rest } = value;
  return rest as T;
}

function parseRaw<T>(raw: string | null): { data: T | null; version: number } {
  if (!raw) return { data: null, version: 0 };
  try {
    const parsed = JSON.parse(raw) as Versioned;
    const version = isPlainRecord(parsed) && typeof parsed._v === "number" ? parsed._v : 0;
    return { data: stripMeta(parsed) as T, version };
  } catch {
    return { data: null, version: 0 };
  }
}

function withMeta(value: unknown, version: number): string {
  if (isPlainRecord(value)) {
    return JSON.stringify({ ...value, _v: version, _updatedAt: new Date().toISOString() });
  }
  return JSON.stringify(value);
}

/* ── Öffentliche Schnittstelle (unverändert für alle Aufrufer) ─────────── */

export async function putJson(path: string, value: unknown): Promise<void> {
  const adapter = rawAdapter();
  if (isPlainRecord(value)) {
    const { version } = parseRaw(await adapter.getRaw(path));
    await adapter.putRaw(path, withMeta(value, version + 1));
    return;
  }
  await adapter.putRaw(path, JSON.stringify(value));
}

export async function getJson<T>(path: string): Promise<T | null> {
  const { data } = parseRaw<T>(await rawAdapter().getRaw(path));
  return data;
}

/** Wie getJson, aber inklusive Versions-Metadaten (Migration/Diagnose). */
export async function getVersionedJson<T>(
  path: string,
): Promise<{ data: T; version: number } | null> {
  const { data, version } = parseRaw<T>(await rawAdapter().getRaw(path));
  return data === null ? null : { data, version };
}

export async function deleteJson(path: string): Promise<void> {
  await rawAdapter().deleteRaw(path);
}

export async function listJson<T>(prefix: string): Promise<T[]> {
  const adapter = rawAdapter();
  if (adapter.listRaw) {
    return (await adapter.listRaw(prefix)).map((raw) => parseRaw<T>(raw).data).filter((d) => d !== null && d !== undefined) as T[];
  }
  const paths = await adapter.listPaths(prefix);
  // Parallel statt nacheinander (Demo-/Listen-Performance, 11.12.2026):
  // jeder Datensatz ist ein eigener Roundtrip — sequenziell summierte
  // sich das bei Blob auf viele Sekunden.
  const rows = await Promise.all(
    paths.map(async (p) => parseRaw<T>(await adapter.getRaw(p)).data),
  );
  return rows.filter((d) => d !== null && d !== undefined) as T[];
}

/** Alle Datensatz-Pfade unter einem Präfix (Migration/Diagnose). */
export const listPaths = (prefix: string) => rawAdapter().listPaths(prefix);

/** Binärdatei ablegen; im Memory-Modus null → Aufrufer nutzt eine Data-URL. */
export const putFile = (path: string, data: Buffer, contentType: string) =>
  rawAdapter().putFile(path, data, contentType);

/** Absoluter lokaler Pfad einer Datei im File-Backend (für die
 *  Ausspiel-Route /api/files) — sonst null. Traversal-sicher über
 *  dieselbe Prüfung wie beim Schreiben. */
export function localFilePath(path: string): string | null {
  if (activeBackend() !== "file") return null;
  return safeFilePath(path);
}

/* ── Transaktionales Lesen→Ändern→Schreiben ────────────────────────────── */

const pathLocks = new Map<string, Promise<unknown>>();

function withPathLock<T>(path: string, fn: () => Promise<T>): Promise<T> {
  const prev = pathLocks.get(path) || Promise.resolve();
  const run = prev.then(fn, fn);
  pathLocks.set(
    path,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Datensatz atomar verändern: `fn` bekommt den aktuellen Stand (oder
 * null) und gibt den neuen Stand zurück (undefined = nichts schreiben).
 * Innerhalb der Instanz serialisiert eine pfadweise Sperre die Zugriffe;
 * instanzübergreifend erkennt der Versions-Vergleich vor dem Schreiben
 * Zwischen-Schreibvorgänge und wendet `fn` auf dem frischen Stand erneut
 * an. `fn` muss deshalb seiteneffektfrei gegenüber dem Datensatz sein.
 */
export async function updateJson<T>(
  path: string,
  fn: (current: T | null) => Promise<T | undefined> | T | undefined,
): Promise<T | null> {
  return withPathLock(path, async () => {
    const adapter = rawAdapter();
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const before = await adapter.getRaw(path);
      const { data, version } = parseRaw<T>(before);
      const next = await fn(data);
      if (next === undefined) return data;
      if (adapter.swapRaw) {
        if (await adapter.swapRaw(path, before, withMeta(next, version + 1))) return next;
        await sleep(15 * (attempt + 1));
        continue;
      }
      // Vor dem Schreiben erneut lesen: Hat jemand anderes (andere
      // Instanz) dazwischen geschrieben, nicht überschreiben, sondern
      // auf dem frischen Stand erneut anwenden.
      const check = parseRaw<T>(await adapter.getRaw(path));
      if (check.version !== version) {
        await sleep(15 * (attempt + 1));
        continue;
      }
      await adapter.putRaw(path, withMeta(next, version + 1));
      return next;
    }
    throw new Error(`updateJson: Versionskonflikt für ${path} nach 6 Versuchen.`);
  });
}

/**
 * Bestands-Migration: Datensätze ohne Versionsfeld erhalten `_v: 1`,
 * ohne ihre Inhalte zu verändern. Läuft im Hintergrund-Job; Rückgabe =
 * Anzahl migrierter Datensätze. Reine Lese-Datensätze bleiben gültig —
 * die Migration ist eine Vereinheitlichung, keine Voraussetzung.
 */
export async function migrateRecordVersions(prefixes: string[]): Promise<number> {
  const adapter = rawAdapter();
  let migrated = 0;
  for (const prefix of prefixes) {
    const paths = await adapter.listPaths(prefix);
    for (const p of paths) {
      const raw = await adapter.getRaw(p);
      if (!raw) continue;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        continue;
      }
      if (isPlainRecord(parsed) && typeof parsed._v !== "number") {
        await adapter.putRaw(p, withMeta(parsed, 1));
        migrated += 1;
      }
    }
  }
  return migrated;
}

/**
 * Selbsttest der Speicher-Schicht: schreibt, liest und verändert einen
 * Test-Datensatz (inkl. Versionsprüfung) und räumt wieder auf. Wird vom
 * Gesundheits-Endpunkt NICHT bei jedem Aufruf ausgeführt (zu teuer),
 * sondern vom Hintergrund-Job; das Ergebnis steht im Job-Bericht.
 */
export async function storeSelfTest(): Promise<{ ok: boolean; detail: string }> {
  // Eindeutiger Probe-Pfad je Lauf: Der Blob-Adapter liest über die
  // öffentliche CDN-URL — ein wiederverwendeter Pfad (früher: Prozess-ID)
  // kann dort kurz den ALTEN Stand liefern (Eventual-Konsistenz) und hat
  // in Produktion dauerhaft „ok: false" im Gesundheits-Signal erzeugt,
  // obwohl der Speicher einwandfrei arbeitete (Fehlalarm, Audit 11.12.2026).
  // Deshalb: frischer Pfad + begrenzte Lese-Wiederholung mit Abstand —
  // der Test bleibt streng (Schreiben/Lesen/updateJson/Version müssen
  // wirklich ankommen), toleriert aber die kurze Sichtbarkeits-Verzögerung.
  const probe = `tmax/meta/selftest-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  async function readUntil<T>(fn: () => Promise<T | null>, ok: (v: T) => boolean): Promise<T | null> {
    for (let attempt = 0; attempt < 6; attempt++) {
      const v = await fn();
      if (v && ok(v)) return v;
      if (attempt < 5) await wait(250 * (attempt + 1));
    }
    return null;
  }
  try {
    await putJson(probe, { probe: true, n: 1 });
    const first = await readUntil(() => getJson<{ n: number }>(probe), (v) => v.n === 1);
    if (!first) return { ok: false, detail: "Lesen nach Schreiben fehlgeschlagen." };
    const updated = await updateJson<{ n: number }>(probe, (cur) => ({ n: (cur?.n || 0) + 1 }));
    if (!updated || updated.n !== 2) return { ok: false, detail: "updateJson ohne Wirkung." };
    const versioned = await readUntil(() => getVersionedJson(probe), (v) => v.version >= 2);
    if (!versioned) return { ok: false, detail: "Versionszähler fehlt." };
    await deleteJson(probe);
    return { ok: true, detail: `Schreiben/Lesen/updateJson ok (Backend: ${activeBackend()}).` };
  } catch (err) {
    return { ok: false, detail: err instanceof Error ? err.message : "Unbekannter Fehler." };
  }
}
