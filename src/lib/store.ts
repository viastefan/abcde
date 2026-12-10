/**
 * Daten-Schicht als ADAPTER: zwei gleichwertige Implementierungen hinter
 * derselben Schnittstelle (putJson/getJson/listJson/deleteJson/putFile).
 *
 *   memory — Server-Speicher (flüchtig, für lokale Entwicklung/Vorschau)
 *   blob   — Vercel Blob (dauerhaft, produktiv)
 *
 * Der Wechsel ist EINE Env-Variable: SCHIFTA_DATA_BACKEND=memory|blob.
 * Ohne Angabe gilt automatisch: blob, sobald ein BLOB_READ_WRITE_TOKEN
 * gesetzt ist, sonst memory. Erzwingt man blob ohne Token, startet die App
 * nicht mit falschen Versprechen, sondern fällt sichtbar auf memory zurück
 * (storeStatus() zeigt den ehrlichen Ist-Zustand für den Admin-Bereich).
 */
import { del, list, put } from "@vercel/blob";

export type DataBackend = "memory" | "blob";

const blobConfigured = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

function forcedBackend(): DataBackend | null {
  const v = (process.env.SCHIFTA_DATA_BACKEND || "").toLowerCase();
  return v === "memory" || v === "blob" ? v : null;
}

/** Welcher Adapter läuft wirklich (nach Fallback-Regeln)? */
export function activeBackend(): DataBackend {
  const forced = forcedBackend();
  if (forced === "memory") return "memory";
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
    durable: backend === "blob",
  };
}

const useBlob = () => activeBackend() === "blob";

/* ── Adapter: Server-Speicher ──────────────────────────────────────────── */

const memory = new Map<string, string>();

const memoryStore = {
  async putJson(path: string, value: unknown): Promise<void> {
    memory.set(path, JSON.stringify(value));
  },
  async getJson<T>(path: string): Promise<T | null> {
    const raw = memory.get(path);
    return raw ? (JSON.parse(raw) as T) : null;
  },
  async deleteJson(path: string): Promise<void> {
    memory.delete(path);
  },
  async putFile(_path: string, _data: Buffer, _contentType: string): Promise<string | null> {
    return null; // Aufrufer fällt auf eine Data-URL im Datensatz zurück
  },
  async listJson<T>(prefix: string): Promise<T[]> {
    const out: T[] = [];
    for (const [key, raw] of memory) {
      if (key.startsWith(prefix)) out.push(JSON.parse(raw) as T);
    }
    return out;
  },
};

/* ── Adapter: Vercel Blob (ein JSON-Objekt pro Datensatz) ──────────────── */

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

const blobStore = {
  async putJson(path: string, value: unknown): Promise<void> {
    await put(path, JSON.stringify(value), {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json",
    });
  },
  async getJson<T>(path: string): Promise<T | null> {
    const { blobs } = await list({ prefix: path, limit: 1 });
    const hit = blobs.find((b) => b.pathname === path);
    if (!hit) return null;
    return fetchJson<T>(hit.url);
  },
  async deleteJson(path: string): Promise<void> {
    const { blobs } = await list({ prefix: path, limit: 1 });
    const hit = blobs.find((b) => b.pathname === path);
    if (hit) await del(hit.url);
  },
  async putFile(path: string, data: Buffer, contentType: string): Promise<string | null> {
    const blob = await put(path, data, {
      access: "public",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType,
    });
    return blob.url;
  },
  async listJson<T>(prefix: string): Promise<T[]> {
    const { blobs } = await list({ prefix, limit: 1000 });
    const out: T[] = [];
    for (const b of blobs) {
      const value = await fetchJson<T>(b.url);
      if (value) out.push(value);
    }
    return out;
  },
};

/* ── Öffentliche Schnittstelle (unverändert für alle Aufrufer) ─────────── */

const store = () => (useBlob() ? blobStore : memoryStore);

export const putJson = (path: string, value: unknown) => store().putJson(path, value);
export const getJson = <T>(path: string) => store().getJson<T>(path);
export const deleteJson = (path: string) => store().deleteJson(path);
export const listJson = <T>(prefix: string) => store().listJson<T>(prefix);
/** Binärdatei ablegen; im Memory-Modus null → Aufrufer nutzt eine Data-URL. */
export const putFile = (path: string, data: Buffer, contentType: string) =>
  store().putFile(path, data, contentType);
