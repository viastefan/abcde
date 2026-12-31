import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import { currentUser } from "@/lib/session";
import { findUser } from "@/lib/auth";
import { isClientOf } from "@/lib/client-gate";
import { companyOfUser, leadsCompany } from "@/lib/company";
import { formerAt } from "@/lib/former";
import { filesInBlob, getJson, localFilePath, readBlobFile } from "@/lib/store";
import { belongsTo } from "@/lib/workdata";
import type { Shift, Task } from "@/lib/types";

/**
 * Mandanten-Prüfung je Datei (Sicherheits-Runde, 13.12.2026): Vorher
 * genügte irgendein Login. Jetzt gehört jede Datei einer Firma bzw.
 * Person — nur wer dazugehört, bekommt sie ausgespielt.
 */
async function mayRead(email: string, rel: string): Promise<boolean> {
  const seg = rel.split("/");
  if (seg[0] !== "tmax") return false;
  const me = await findUser(email);
  if (!me) return false;
  const myCompany = await companyOfUser(me);
  const kind = seg[1];
  if (kind === "documents") return Boolean(myCompany && seg[2] === myCompany.id);
  if (kind === "sites") return Boolean((myCompany && seg[2] === myCompany.id) || me.memberships?.some((m) => m.companyId === seg[2]));
  // Profilbilder sieht jedes Konto, das die (nicht ratbare) Adresse bekommen hat: Team, zweiter Arbeitgeber, Marktplatz-Zusage.
  if (kind === "users" && seg[3] === "avatar") return true;
  // Räume, Geräte, Putzmittel: das ganze Team der Firma, auch beim zweiten Arbeitgeber.
  // Auftraggeber sehen sie nicht.
  if (kind === "room-photos" || kind === "supply-photos" || kind === "device-photos")
    return Boolean((myCompany && seg[2] === myCompany.id && (me.memberRole !== "client" || myCompany.ownerEmail === email.toLowerCase())) || me.memberships?.some((m) => m.companyId === seg[2] && m.memberRole !== "client"));
  if (kind === "shifts" || kind === "walks" || kind === "users") {
    const owner = decodeURIComponent(seg[2] || "").toLowerCase();
    if (owner === email.toLowerCase()) return true;
    const other = await findUser(owner);
    const theirs = other ? await companyOfUser(other) : null;
    if (!myCompany || isClientOf(me, myCompany)) return false;
    // Auch wer gerade einen anderen Arbeitgeber gewählt hat, gehört weiter zum Team.
    if (!other || (theirs?.id !== myCompany.id && !other.memberships?.some((m) => m.companyId === myCompany.id))) {
      // Ausgetreten oder Konto gelöscht: die Schichtfotos bleiben Unterlagen der Firma, lesen darf sie nur noch die Leitung.
      if (kind !== "shifts" || !leadsCompany(me, myCompany) || !(await formerAt(myCompany.id, owner))) return false;
      const kept = await getJson<Shift>(`tmax/shifts/${seg[2]}/${seg[3]}.json`);
      return Boolean(kept) && belongsTo(myCompany.id, owner, kept!);
    }
    if (kind !== "shifts") return true;
    // Fotos aus Schichten bei einem anderen Arbeitgeber gehen diese Firma nichts an.
    const shift = await getJson<Shift>(`tmax/shifts/${seg[2]}/${seg[3]}.json`);
    return !shift || belongsTo(myCompany.id, owner, shift);
  }
  if (kind === "absfiles") {
    // tmax/absfiles/<Firma>/<E-Mail der Person>/<Datei>: nur die Person selbst
    // und die Leitung derselben Firma sehen Krankmeldungen.
    if (!myCompany || seg[2] !== myCompany.id) return false;
    const owner = decodeURIComponent(seg[3] || "").toLowerCase();
    return owner === email.toLowerCase() || me.role === "lead";
  }
  if (kind === "tasks") {
    const task = await getJson<Task>(`tmax/tasks/${seg[2]}.json`);
    if (!task) return false;
    return (
      (task.forEmail || "").toLowerCase() === email.toLowerCase() ||
      Boolean(myCompany && task.companyId === myCompany.id)
    );
  }
  return false;
}

/**
 * Ausspiel-Route für Dateien des File-Backends (12.12.2026):
 * putFile liefert im File-Modus /api/files/<pfad> statt einer
 * unbrauchbaren file://-URL. Nur eingeloggte Nutzer, Traversal-
 * sicher (safeFilePath in der Speicher-Schicht), Content-Type
 * nach Endung. Im Blob-Betrieb zeigen die URLs direkt auf Blob —
 * diese Route antwortet dann 404.
 */

/**
 * Pfad so schreiben, wie er abgelegt ist: E-Mail-Adressen stehen kodiert darin („a%40b.de"). Vercel dekodiert die
 * Adresse einmal öfter als der lokale Server, es kommt also mal „a%40b.de", mal „a@b.de" an (live gefunden, 28.12.2026).
 */
function storedPath(rel: string): string | null {
  try {
    return rel.split("/").map((s) => encodeURIComponent(decodeURIComponent(s))).join("/");
  } catch {
    return null;
  }
}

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
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const { path } = await params;
  const rel = storedPath((path || []).join("/"));
  if (!rel) return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
  // Nur hochgeladene Dateien (Fotos, PDFs …), nie Datensätze: JSON-
  // Records (Nutzer, Codes, Schichten) waren sonst für jeden Eingeloggten
  // lesbar (Sicherheits-Prüfung, 13.12.2026).
  const ext0 = rel.split(".").pop()?.toLowerCase() || "";
  if (!TYPES[ext0]) return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
  if (rel.split("/").some((seg) => seg === ".." || seg === "")) {
    return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
  }
  if (!(await mayRead(session.email, rel))) {
    return NextResponse.json({ error: "Kein Zugriff." }, { status: 403 });
  }
  let data: Buffer;
  if (filesInBlob()) {
    // Private Blob-Ablage (SCHIFTA_BLOB_PRIVATE_TOKEN): Ausspielen nur
    // über diese login-geschützte Route mit dem Server-Schlüssel.
    const file = await readBlobFile(rel);
    if (!file) return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
    data = file.data;
  } else {
    const full = localFilePath(rel);
    if (!full) return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
    try {
      data = await readFile(full);
    } catch {
      return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
    }
  }
  const ext = rel.split(".").pop()?.toLowerCase() || "";
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": TYPES[ext] || "application/octet-stream",
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
