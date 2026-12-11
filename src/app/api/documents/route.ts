import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { documentPath, listDocuments, storeDocument } from "@/lib/documents";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, putJson } from "@/lib/store";
import {
  DOCUMENT_VISIBILITY_LABELS,
  type CompanyDocument,
  type DocumentVisibility,
} from "@/lib/types";

/**
 * Dokumente (Bündel 10): Der Admin lädt Dateien je Objekt hoch und
 * bestimmt, wer sie sieht (Team / Auftraggeber / Alle). Kräfte sehen
 * Team + Alle, Clients nur ihre Objekte mit Clients-/Alle-Freigabe.
 * Die Vertrags-Stammdaten bleiben der eigene Bereich daneben.
 */

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 }) };
  const company = await companyOfUser(me);
  return { session, me, company };
}

/** Dokumente der Firma — gefiltert nach Rolle und Freigabe. */
export async function GET() {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ company: null, documents: [] });
  const all = await listDocuments(company.id);
  let documents: CompanyDocument[];
  if (me.role === "lead") {
    documents = all;
  } else if (me.memberRole === "client") {
    // Clients sehen nur Dokumente ihrer eigenen Objekte (clientEmail).
    const mySites = new Set(
      (company.sites || [])
        .filter((s) => s.clientEmail?.toLowerCase() === me.email.toLowerCase())
        .map((s) => s.id),
    );
    documents = all.filter(
      (d) => (d.visibility === "clients" || d.visibility === "all") && (!d.siteId || mySites.has(d.siteId)),
    );
  } else {
    documents = all.filter((d) => d.visibility === "team" || d.visibility === "all");
  }
  return NextResponse.json({
    company: { id: company.id, name: company.name, sites: company.sites || [] },
    me: { email: me.email, name: me.name, role: me.role, memberRole: me.memberRole || "worker" },
    documents,
  });
}

/** Dokument hochladen (nur Admin). */
export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Keine Firma gefunden." }, { status: 400 });
  if (me.role !== "lead") return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const fileName = cleanText(body.fileName, 160);
  const title = cleanText(body.title, 120) || fileName;
  if (!title || !fileName) {
    return NextResponse.json({ error: "Titel und Datei werden gebraucht." }, { status: 400 });
  }
  const stored = await storeDocument(company.id, body.file);
  if (!stored) {
    return NextResponse.json(
      { error: "Diese Datei geht nicht (PDF, Bild, Text oder Office, max. 4 MB)." },
      { status: 400 },
    );
  }
  const visibility: DocumentVisibility = (["team", "clients", "all"] as DocumentVisibility[]).includes(
    body.visibility,
  )
    ? body.visibility
    : "team";
  const siteId = cleanText(body.siteId, 80);
  const site = siteId ? (company.sites || []).find((s) => s.id === siteId) : undefined;
  const doc: CompanyDocument = {
    id: randomUUID(),
    companyId: company.id,
    title,
    fileName,
    fileUrl: stored.fileUrl,
    contentType: stored.contentType,
    sizeBytes: stored.sizeBytes,
    siteId: site?.id,
    siteName: site?.name,
    visibility,
    uploadedBy: me.email,
    uploadedByName: me.name,
    createdAt: new Date().toISOString(),
  };
  await putJson(documentPath(company.id, doc.id), doc);
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "document.upload",
    summary: `Dokument hochgeladen: ${doc.title} (${DOCUMENT_VISIBILITY_LABELS[visibility]}${doc.siteName ? ` · ${doc.siteName}` : ""})`,
  });
  return NextResponse.json({ document: doc }, { status: 201 });
}

/** Dokument löschen (nur Admin). */
export async function PATCH(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Keine Firma gefunden." }, { status: 400 });
  if (me.role !== "lead") return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  if (String(body.action || "") !== "delete" || !id) {
    return NextResponse.json({ error: "Unbekannte Aktion." }, { status: 400 });
  }
  const existing = await getJson<CompanyDocument>(documentPath(company.id, id));
  if (!existing) return NextResponse.json({ error: "Dokument nicht gefunden." }, { status: 404 });
  await deleteJson(documentPath(company.id, id));
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "document.delete",
    summary: `Dokument entfernt: ${existing.title}`,
  });
  return NextResponse.json({ ok: true });
}
