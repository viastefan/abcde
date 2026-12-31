/**
 * Foto-Ablage für Rundgänge und Session-Story (Bündel 7): EINE zentrale
 * Stelle für Annahme, Prüfung und Speicherung — vorher war die Logik in
 * zwei Routen dupliziert (nur dort wurde z. B. die Größe begrenzt, ein
 * SVG wäre als „image/*" durchgerutscht).
 *
 * Regeln: nur JPEG/PNG/WebP (kein SVG/GIF), höchstens ~2 MB Bilddaten
 * (Data-URL-Länge gedeckelt), Ablage über die Speicher-Schicht (putFile):
 * Blob/File liefern eine Datei-URL, im Memory-Modus bleibt die Data-URL
 * im Datensatz (Vorschau-Betrieb). Ungültige Bilder → undefined (die
 * Route entscheidet, ob der Eintrag dann ohne Foto weiterläuft).
 */
import { randomUUID } from "crypto";
import { deleteJson, listPaths, putFile } from "./store";

const ALLOWED: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Data-URL-Obergrenze (~2,1 MB Binärdaten nach Base64). */
const MAX_DATA_URL_LENGTH = 2_800_000;

export async function storePhoto(dirPath: string, dataUrl: unknown): Promise<string | undefined> {
  if (typeof dataUrl !== "string") return undefined;
  if (dataUrl.length > MAX_DATA_URL_LENGTH) return undefined;
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return undefined;
  const ext = ALLOWED[match[1].toLowerCase()];
  if (!ext) return undefined; // z. B. SVG/GIF werden nicht angenommen
  let buffer: Buffer;
  try {
    buffer = Buffer.from(match[2], "base64");
  } catch {
    return undefined;
  }
  if (buffer.length === 0 || buffer.length > 2_200_000) return undefined;
  const url = await putFile(`${dirPath}/${randomUUID()}.${ext}`, buffer, match[1].toLowerCase());
  return url ?? dataUrl;
}

/** Alle Profilbilder einer Person entfernen, außer dem, das gerade gilt. */
export async function dropAvatars(email: string, keepUrl?: string): Promise<void> {
  const keep = keepUrl ? decodeURIComponent(keepUrl.split("?")[0].split("/").pop() || "") : "";
  for (const p of await listPaths(`tmax/users/${encodeURIComponent(email.toLowerCase())}/avatar/`)) if (!keep || p.split("/").pop() !== keep) await deleteJson(p);
}
