/**
 * Dokumente (Bündel 10): Datei-Bereich der Firma — der Admin lädt
 * Verträge, Nachweise und Anleitungen je Objekt hoch; Kräfte und
 * Auftraggeber sehen die für sie freigegebenen Dokumente. Die Ablage
 * läuft über die Speicher-Schicht (Bündel 7, putFile): Blob/Datei
 * liefern eine URL, im Memory-Modus bleibt die Data-URL im Datensatz.
 * (Die Vertrags-Stammdaten mit Sätzen für Rechnungen bleiben ein
 * eigener Bereich — Dokumente sind Dateien, keine Stammdaten.)
 */
import { randomUUID } from "crypto";
import { listJson, putFile } from "./store";
import type { Company, CompanyDocument } from "./types";

export const documentPath = (companyId: string, id: string) =>
  `tmax/documents/${companyId}/${id}.json`;
export const documentPrefix = (companyId: string) => `tmax/documents/${companyId}/`;

/** Alle Dokumente einer Firma, neueste zuerst. */
export async function listDocuments(companyId: string): Promise<CompanyDocument[]> {
  const all = await listJson<CompanyDocument>(documentPrefix(companyId));
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Was diese Person sehen darf: Leitung alles, Kräfte die Team-Freigaben, Auftraggeber nur ihre Objekte. */
export function visibleDocuments(me: { email: string; role: string; memberRole?: string }, company: Company, all: CompanyDocument[]): CompanyDocument[] {
  if (me.role === "lead") return all;
  const own = all.filter((d) => d.ownerEmail && d.ownerEmail === me.email.toLowerCase());
  all = all.filter((d) => !d.ownerEmail);
  if (me.memberRole !== "client") return [...own, ...all.filter((d) => d.visibility === "team" || d.visibility === "all")];
  const mine = new Set((company.sites || []).filter((s) => s.clientEmail?.toLowerCase() === me.email.toLowerCase()).map((s) => s.id));
  return [...own, ...all.filter((d) => (d.visibility === "clients" || d.visibility === "all") && (!d.siteId || mine.has(d.siteId)))];
}

const EXT_BY_TYPE: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "text/plain": "txt",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};

/** Erlaubte Dokument-Typen (kein SVG/HTML — nichts Ausführbares). */
export const DOCUMENT_TYPES = Object.keys(EXT_BY_TYPE);

/** Obergrenze der Datei (~4 MB Binärdaten). */
export const MAX_DOCUMENT_BYTES = 4_200_000;

/**
 * Hochgeladene Datei entgegennehmen (Data-URL vom Client): Typ und
 * Größe prüfen, über die Speicher-Schicht ablegen. Gibt die Ablage-URL
 * (oder die Data-URL als Vorschau-Fallback) + Metadaten zurück —
 * ungültige Dateien liefern undefined.
 */
export async function storeDocument(
  companyId: string,
  dataUrl: unknown,
): Promise<{ fileUrl: string; contentType: string; sizeBytes: number } | undefined> {
  if (typeof dataUrl !== "string") return undefined;
  const match = /^data:([a-zA-Z0-9.+-]+\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return undefined;
  const contentType = match[1].toLowerCase();
  const ext = EXT_BY_TYPE[contentType];
  if (!ext) return undefined;
  let buffer: Buffer;
  try {
    buffer = Buffer.from(match[2], "base64");
  } catch {
    return undefined;
  }
  if (buffer.length === 0 || buffer.length > MAX_DOCUMENT_BYTES) return undefined;
  const url = await putFile(
    `tmax/documents/${companyId}/files/${randomUUID()}.${ext}`,
    buffer,
    contentType,
  );
  return { fileUrl: url ?? dataUrl, contentType, sizeBytes: buffer.length };
}
