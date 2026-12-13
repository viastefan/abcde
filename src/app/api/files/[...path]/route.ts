import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { currentUser } from "@/lib/session";
import { localFilePath } from "@/lib/store";

/**
 * Ausspiel-Route für Dateien des File-Backends (12.12.2026):
 * putFile liefert im File-Modus /api/files/<pfad> statt einer
 * unbrauchbaren file://-URL. Nur eingeloggte Nutzer, Traversal-
 * sicher (safeFilePath in der Speicher-Schicht), Content-Type
 * nach Endung. Im Blob-Betrieb zeigen die URLs direkt auf Blob —
 * diese Route antwortet dann 404.
 */

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
  txt: "text/plain; charset=utf-8",
  csv: "text/csv; charset=utf-8",
};

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const { path } = await params;
  const rel = (path || []).join("/");
  // Nur hochgeladene Dateien (Fotos, PDFs …), nie Datensätze: JSON-
  // Records (Nutzer, Codes, Schichten) waren sonst für jeden Eingeloggten
  // lesbar (Sicherheits-Prüfung, 13.12.2026).
  const ext0 = rel.split(".").pop()?.toLowerCase() || "";
  if (!TYPES[ext0]) return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
  const full = localFilePath(rel);
  if (!full) return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
  let data: Buffer;
  try {
    data = await readFile(full);
  } catch {
    return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
  }
  const ext = rel.split(".").pop()?.toLowerCase() || "";
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": TYPES[ext] || "application/octet-stream",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
