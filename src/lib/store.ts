/**
 * Dünne Datenschicht über Vercel Blob — ein JSON-Objekt pro Datensatz,
 * dasselbe Muster wie bei Myulo. Ohne BLOB_READ_WRITE_TOKEN (lokale
 * Entwicklung) fällt der Speicher auf einen In-Memory-Ersatz zurück,
 * damit die App überall startet; produktiv gehört ein Blob-Store ans
 * Vercel-Projekt.
 */
import { del, list, put } from "@vercel/blob";

const hasBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);

const memory = new Map<string, string>();

export async function putJson(path: string, value: unknown): Promise<void> {
  const body = JSON.stringify(value);
  if (!hasBlob()) {
    memory.set(path, body);
    return;
  }
  await put(path, body, {
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
  });
}

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export async function getJson<T>(path: string): Promise<T | null> {
  if (!hasBlob()) {
    const raw = memory.get(path);
    return raw ? (JSON.parse(raw) as T) : null;
  }
  const { blobs } = await list({ prefix: path, limit: 1 });
  const hit = blobs.find((b) => b.pathname === path);
  if (!hit) return null;
  return fetchJson<T>(hit.url);
}

export async function deleteJson(path: string): Promise<void> {
  if (!hasBlob()) {
    memory.delete(path);
    return;
  }
  const { blobs } = await list({ prefix: path, limit: 1 });
  const hit = blobs.find((b) => b.pathname === path);
  if (hit) await del(hit.url);
}

/**
 * Binärdatei (z. B. Rundgang-Foto) ablegen. Mit Blob-Store: echte Datei,
 * Rückgabe ist die öffentliche URL. Ohne Blob-Store: null — der Aufrufer
 * fällt dann auf eine Data-URL im Datensatz zurück (Vorschau-Modus).
 */
export async function putFile(path: string, data: Buffer, contentType: string): Promise<string | null> {
  if (!hasBlob()) return null;
  const blob = await put(path, data, {
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType,
  });
  return blob.url;
}

export async function listJson<T>(prefix: string): Promise<T[]> {
  if (!hasBlob()) {
    const out: T[] = [];
    for (const [key, raw] of memory) {
      if (key.startsWith(prefix)) out.push(JSON.parse(raw) as T);
    }
    return out;
  }
  const { blobs } = await list({ prefix, limit: 1000 });
  const out: T[] = [];
  for (const b of blobs) {
    const value = await fetchJson<T>(b.url);
    if (value) out.push(value);
  }
  return out;
}
