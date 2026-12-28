import { readFile } from "fs/promises";
import { activeBackend, localFilePath, readBlobFile } from "./store";

const FILE = /^\/api\/files\/(tmax\/[^?#]+)$/;

/**
 * Datei zu einer gespeicherten Adresse lesen (Data-URL, /api/files/… oder alte öffentliche Blob-Adresse).
 * Für PDFs: der Server hat dort keine Anmeldung und kann /api/files nicht selbst aufrufen.
 * Fremde Adressen werden nie abgerufen.
 */
export async function storedFile(url: string): Promise<Buffer | null> {
  try {
    const data = /^data:[\w/+.-]+;base64,(.+)$/.exec(url);
    if (data) return Buffer.from(data[1], "base64");
    const own = FILE.exec(url);
    if (own) {
      const rel = own[1].split("/").map(decodeURIComponent).join("/");
      if (rel.split("/").some((s) => s === ".." || !s)) return null;
      if (activeBackend() === "blob") return (await readBlobFile(rel))?.data || null;
      const full = localFilePath(rel);
      return full ? await readFile(full) : null;
    }
    const u = new URL(url);
    if (u.protocol !== "https:" || !u.hostname.endsWith(".public.blob.vercel-storage.com")) return null;
    const res = await fetch(u, { signal: AbortSignal.timeout(15_000) });
    return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
  } catch {
    return null;
  }
}
