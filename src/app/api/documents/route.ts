import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { isClientOf, ownSites } from "@/lib/client-gate";
import { companyMembers, companyOfUser } from "@/lib/company";
import { dropFile, isId, MAX_PARTS, takePart } from "@/lib/chat-files";
import { documentPath, listDocuments, storeDocument, visibleDocuments } from "@/lib/documents";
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
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  return { session, me, company };
}

/** Dokumente der Firma — gefiltert nach Rolle und Freigabe. */
export async function GET() {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ company: null, documents: [] });
  const documents = visibleDocuments(me, company, await listDocuments(company.id));
  return NextResponse.json({
    company: { id: company.id, name: company.name, sites: me.role === "lead" ? company.sites || [] : (isClientOf(me, company) ? ownSites(me, company.sites) : company.sites || []).map(({ clientEmail: _c, ...rest }) => rest) },
    me: { email: me.email, name: me.name, role: me.role, memberRole: me.memberRole || "worker" },
    documents,
  });
}

/**
 * Dokument hochladen. Die Leitung legt alles ab; alle anderen nur ein eigenes
 * Dokument (z. B. Foto des auf Papier übergebenen Vertrags), sichtbar für sie und die Leitung.
 * `forSign`: nur die Datei für einen Vertrag zum Unterschreiben, ohne Eintrag in der Liste.
 */
export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const lead = me.role === "lead";
  const forSign = body.forSign === true;
  // Hochladen bleibt Sache der Leitung. Die eine Ausnahme: eine Kraft legt ausdrücklich ein persönliches Dokument ab
  // (`personal: true`, z. B. das Foto des Papier-Vertrags). Auftraggeber laden nie hoch, und Dateien zum
  // Unterschreiben schickt nur die Leitung. So bleibt jede andere Anfrage von außen bei 403 (Rechte-Prüfung im Kernfluss-Test).
  if (!lead && (isClientOf(me, company) || forSign || body.personal !== true)) {
    return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  }
  const fileName = cleanText(body.fileName, 160);
  const title = cleanText(body.title, 120) || fileName;
  if (!title || !fileName) {
    return NextResponse.json({ error: "Titel und Datei werden gebraucht." }, { status: 400 });
  }
  let fileId: string | undefined;
  let stored: Awaited<ReturnType<typeof storeDocument>>;
  if (body.upload !== undefined) {
    // In Stücken (iPhone): bis 25 MB, jede Dateiart.
    const index = Number(body.index), total = Number(body.total);
    if (!isId(body.upload) || !Number.isInteger(index) || !Number.isInteger(total) || total < 1 || index < 0 || index >= total || typeof body.data !== "string" || !body.data)
      return NextResponse.json({ error: "Die Datei kam nicht richtig an." }, { status: 400 });
    if (total > MAX_PARTS) return NextResponse.json({ error: "Die Datei ist zu groß, höchstens 25 MB." }, { status: 413 });
    try {
      const file = await takePart({ companyId: company.id, owner: me.email.toLowerCase(), toEmail: forSign ? "agreement" : "document", upload: body.upload, index, total, name: fileName, type: body.type, data: body.data });
      if (!file) return NextResponse.json({ ok: true });
      if (forSign) return NextResponse.json({ fileId: file.id });
      fileId = file.id;
      stored = { fileUrl: "", contentType: file.type, sizeBytes: file.size };
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : "Das Hochladen hat nicht geklappt." }, { status: 400 });
    }
  } else if (forSign) {
    return NextResponse.json({ error: "Die Datei kam nicht richtig an." }, { status: 400 });
  } else stored = await storeDocument(company.id, body.file);
  if (!stored) {
    return NextResponse.json(
      { error: "Diese Datei geht nicht (PDF, Bild, Text oder Office, max. 4 MB)." },
      { status: 400 },
    );
  }
  // Persönlich: immer bei allen außer der Leitung, bei ihr nur mit gewählter Person.
  let ownerEmail: string | undefined = lead ? undefined : me.email.toLowerCase();
  const person = cleanText(body.person, 200)?.toLowerCase();
  if (lead && person) {
    if (!(await companyMembers(company.id)).some((m) => m.email.toLowerCase() === person)) return NextResponse.json({ error: "Diese Person ist nicht in deiner Firma." }, { status: 404 });
    ownerEmail = person;
  }
  const visibility: DocumentVisibility = ownerEmail ? "lead" : VISIBILITIES.includes(body.visibility) ? body.visibility : "team";
  const siteId = cleanText(body.siteId, 80);
  const siteName = cleanText(body.siteName, 80)?.toLowerCase();
  const site = (company.sites || []).find((s) => (siteId ? s.id === siteId : Boolean(siteName) && s.name.trim().toLowerCase() === siteName));
  if (siteName && !site) return NextResponse.json({ error: "Dieses Objekt gibt es nicht." }, { status: 404 });
  const id = randomUUID();
  const doc: CompanyDocument = {
    id,
    companyId: company.id,
    title,
    fileName,
    fileUrl: fileId ? `/api/documents/file?id=${id}` : stored.fileUrl,
    ...(fileId ? { fileId } : {}),
    contentType: stored.contentType,
    sizeBytes: stored.sizeBytes,
    siteId: site?.id,
    siteName: site?.name,
    ownerEmail,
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

const VISIBILITIES: DocumentVisibility[] = ["lead", "team", "clients", "all"];

/** Dokument löschen oder neu freigeben (nur Admin). */
export async function PATCH(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const action = String(body.action || "");
  if (!["delete", "visibility"].includes(action) || !id || (action === "visibility" && !VISIBILITIES.includes(body.visibility))) {
    return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
  }
  const existing = await getJson<CompanyDocument>(documentPath(company.id, id));
  if (!existing) return NextResponse.json({ error: "Dokument nicht gefunden." }, { status: 404 });
  if (action === "visibility" && existing.ownerEmail && body.visibility !== "lead") {
    return NextResponse.json({ error: "Das ist ein persönliches Dokument, es bleibt bei der Person und der Leitung." }, { status: 400 });
  }
  if (action === "visibility") {
    const document: CompanyDocument = { ...existing, visibility: body.visibility };
    await putJson(documentPath(company.id, id), document);
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: me.email,
      action: "document.visibility",
      summary: `Freigabe geändert: ${existing.title} (${DOCUMENT_VISIBILITY_LABELS[document.visibility]})`,
    });
    return NextResponse.json({ document });
  }
  await deleteJson(documentPath(company.id, id));
  if (existing.fileId) await dropFile(company.id, existing.fileId);
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "document.delete",
    summary: `Dokument entfernt: ${existing.title}`,
  });
  return NextResponse.json({ ok: true });
}
