import { randomUUID } from "crypto";
import { readFile } from "fs/promises";
import { filesInBlob, deleteJson, getJson, localFilePath, putFile, putJson, readBlobFile } from "./store";
import type { ChatFile } from "./types";

/**
 * Anhänge im Chat (Stefan, 15.12.2026, 21:57 Uhr): Fotos, Videos, PDFs, jede Datei.
 * Vercel nimmt höchstens 4,5 MB je Anfrage, deshalb kommen Dateien in Stücken
 * (`CHUNK` Bytes) und werden hier zusammengesetzt. Ausgeliefert wird nur über
 * `/api/chat/file?id=…` an die Teilnehmer des Gesprächs, nie über die Speicher-Adresse.
 */
export const MAX_FILE = 25 * 1024 * 1024;
export const MAX_PARTS = 10;
export const MAX_FILES = 10;

type Meta = ChatFile & { companyId: string; owner: string; toEmail: string; path: string; data?: string; createdAt: string };

const metaPath = (companyId: string, id: string) => `tmax/chat-filemeta/${companyId}/${id}.json`;
const partPath = (owner: string, upload: string, i: number) => `tmax/chat-parts/${encodeURIComponent(owner)}/${upload}/${i}.json`;
export const isId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

export const cleanName = (v: unknown) =>
  (typeof v === "string" ? v : "").replace(/[\\/\u0000-\u001f"<>]/g, " ").replace(/\s+/g, " ").trim().slice(-120) || "Datei";
const cleanType = (v: unknown) => (typeof v === "string" && /^[\w.+-]+\/[\w.+-]+$/.test(v) ? v.toLowerCase().slice(0, 120) : "application/octet-stream");

/** Ein Stück ablegen; beim letzten entsteht die Datei. `null` = es fehlen noch Stücke. */
export async function takePart(o: { companyId: string; owner: string; toEmail: string; upload: string; index: number; total: number; name: unknown; type: unknown; secs?: unknown; data: string }): Promise<ChatFile | null> {
  if (o.total > 1) await putJson(partPath(o.owner, o.upload, o.index), { d: o.data });
  if (o.index !== o.total - 1) return null;
  const parts: Buffer[] = [];
  for (let i = 0; i < o.total - 1; i++) {
    const p = await getJson<{ d: string }>(partPath(o.owner, o.upload, i));
    if (!p) throw new Error("Ein Teil der Datei fehlt. Bitte noch einmal senden.");
    parts.push(Buffer.from(p.d, "base64"));
  }
  parts.push(Buffer.from(o.data, "base64"));
  const buf = Buffer.concat(parts);
  if (o.total > 1) await Promise.all(Array.from({ length: o.total }, (_, i) => deleteJson(partPath(o.owner, o.upload, i)).catch(() => undefined)));
  if (!buf.length) throw new Error("Die Datei ist leer.");
  if (buf.length > MAX_FILE) throw new Error("Die Datei ist zu groß, höchstens 25 MB.");
  const id = randomUUID();
  const type = cleanType(o.type);
  const secs = Number(o.secs);
  // Dauer nur bei Audio und nur in vernünftigen Grenzen (bis 10 Minuten); sie dient allein der Anzeige.
  const file: ChatFile = { id, name: cleanName(o.name), type, size: buf.length, ...(type.startsWith("audio/") && Number.isFinite(secs) && secs > 0 && secs <= 600 ? { secs: Math.round(secs) } : {}) };
  // Neutraler Speichername und -typ: direkt aufgerufen wird nichts ausgeführt.
  const path = `tmax/chat-files/${o.companyId}/${id}.bin`;
  const url = await putFile(path, buf, "application/octet-stream");
  await putJson(metaPath(o.companyId, id), { ...file, companyId: o.companyId, owner: o.owner, toEmail: o.toEmail, path, createdAt: new Date().toISOString(), ...(url ? {} : { data: buf.toString("base64") }) } satisfies Meta);
  return file;
}

/** Datei samt Ablage löschen (Anhänge am Objekt). */
export async function dropFile(companyId: string, id: string): Promise<void> {
  const m = await fileMeta(companyId, id);
  if (!m) return;
  if (!m.data) await deleteJson(m.path).catch(() => undefined);
  await deleteJson(metaPath(companyId, id));
}

const INLINE = /^(image\/(jpeg|png|gif|webp|heic|heif)|video\/|audio\/|application\/pdf$|text\/plain$)/;

/** Datei ausliefern, als Strom: sonst begrenzt Vercel die Antwort auf 4,5 MB. */
export function fileResponse(m: { name: string; type: string }, data: Buffer, save: boolean): Response {
  const inline = INLINE.test(m.type) && !save;
  let at = 0;
  const body = new ReadableStream<Uint8Array>({
    pull(c) {
      if (at >= data.length) return c.close();
      c.enqueue(new Uint8Array(data.subarray(at, at + 262_144)));
      at += 262_144;
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": inline ? m.type : "application/octet-stream",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${m.name.replace(/[^\x20-\x7e]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(m.name)}`,
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
    },
  });
}

export const fileMeta = (companyId: string, id: string) => getJson<Meta>(metaPath(companyId, id));

export async function fileData(m: Meta): Promise<Buffer | null> {
  if (m.data) return Buffer.from(m.data, "base64");
  if (filesInBlob()) return (await readBlobFile(m.path))?.data || null;
  const full = localFilePath(m.path);
  return full ? readFile(full).catch(() => null) : null;
}

/** Nur eigene, für genau dieses Gespräch hochgeladene Dateien. */
export async function ownFiles(companyId: string, owner: string, toEmail: string, ids: unknown): Promise<ChatFile[]> {
  if (!Array.isArray(ids)) return [];
  const all = await Promise.all(ids.filter(isId).slice(0, MAX_FILES).map((id) => fileMeta(companyId, id)));
  return all.filter((m): m is Meta => Boolean(m && m.owner === owner && m.toEmail === toEmail)).map(({ id, name, type, size, secs }) => ({ id, name, type, size, ...(secs ? { secs } : {}) }));
}

/** Kurztext für Liste und Mitteilung, wenn die Nachricht keinen Text hat. */
export function previewOf(m: { body?: string; files?: ChatFile[]; place?: unknown; removedAt?: string; retractedAt?: string }): string {
  if (m.retractedAt) return "Nachricht zurückgezogen";
  if (m.removedAt) return "Nachricht entfernt";
  if (m.body) return m.body;
  if (m.place) return "📍 Standort";
  if (m.files?.length === 1 && m.files[0].type.startsWith("audio/")) return "🎤 Sprachnachricht";
  const f = m.files || [];
  if (!f.length) return "";
  const is = (t: string) => f.every((x) => x.type.startsWith(t));
  if (is("image/")) return f.length === 1 ? "📷 Foto" : `📷 ${f.length} Fotos`;
  if (is("video/")) return f.length === 1 ? "🎬 Video" : `🎬 ${f.length} Videos`;
  return f.length === 1 ? `📎 ${f[0].name}` : `📎 ${f.length} Dateien`;
}
