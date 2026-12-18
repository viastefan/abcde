/**
 * Gespeicherte Dokumente aus Vorlagen (13.12.2026), je Konto wie die
 * Verträge. Beim ersten Speichern eines Kundenvertrags oder Angebots mit
 * Monatspreis entsteht zusätzlich ein Vertrags-Entwurf in /api/contracts,
 * damit er in der Vertragsliste steht.
 */
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, listJson, putJson } from "@/lib/store";
import { parseEuro, templateById, type SavedDoc } from "@/lib/templates";
import type { Contract } from "@/lib/types";

const enc = (email: string) => encodeURIComponent(email.toLowerCase());
const docPath = (email: string, id: string) => `tmax/template-docs/${enc(email)}/${id}.json`;
const docPrefix = (email: string) => `tmax/template-docs/${enc(email)}/`;
const contractPath = (email: string, id: string) => `tmax/contracts/${enc(email)}/${id}.json`;
const ID = /^[a-f0-9-]{36}$/;

export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const docs = await listJson<SavedDoc>(docPrefix(session.email));
  docs.sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
  return NextResponse.json({ docs });
}

function cleanValues(v: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!v || typeof v !== "object") return out;
  for (const [k, val] of Object.entries(v as Record<string, unknown>).slice(0, 40)) {
    if (/^[a-z_]{1,40}$/.test(k) && typeof val === "string") out[k] = val.trim().slice(0, 300);
  }
  return out;
}

export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const template = typeof body.templateId === "string" ? templateById(body.templateId) : undefined;
  if (!template) return NextResponse.json({ error: "Unbekannte Vorlage." }, { status: 400 });
  const text = typeof body.text === "string" ? body.text.slice(0, 40_000) : "";
  if (!text.trim()) return NextResponse.json({ error: "Der Text ist leer." }, { status: 400 });
  const title = (typeof body.title === "string" && body.title.trim().slice(0, 140)) || template.title;
  const values = cleanValues(body.values);
  const now = new Date().toISOString();

  const id = typeof body.id === "string" && ID.test(body.id) ? body.id : null;
  const existing = id ? await getJson<SavedDoc>(docPath(session.email, id)) : null;
  const doc: SavedDoc = existing
    ? { ...existing, title, text, values, updatedAt: now }
    : { id: randomUUID(), userEmail: session.email.toLowerCase(), templateId: template.id, title, text, values, createdAt: now };

  // Kundenvertrag oder Angebot mit Monatspreis: einmal als Entwurf in die Verträge.
  let contractNote: string | undefined;
  if (!doc.contractId && template.service === "unterhalt") {
    const fee = parseEuro(values.preis);
    const client = (values.kunde || "").slice(0, 120);
    if (client && fee) {
      const start = /^\d{4}-\d{2}-\d{2}$/.test(values.start || "") ? values.start : undefined;
      const notice = Number(values.kuendigung);
      const contract: Contract = {
        id: randomUUID(),
        userEmail: session.email,
        client,
        hourlyRate: 0,
        billing: "pauschal",
        monthlyFee: fee,
        service: "unterhalt",
        site: values.objekt ? values.objekt.slice(0, 120) : undefined,
        rhythm: values.turnus ? values.turnus.slice(0, 80) : undefined,
        startDate: start,
        noticeMonths: Number.isFinite(notice) && notice >= 0 && notice <= 36 ? notice : undefined,
        note: `Aus der Vorlage „${template.title}“ gespeichert.`,
        status: "entwurf",
        createdAt: now,
      };
      await putJson(contractPath(session.email, contract.id), contract);
      doc.contractId = contract.id;
      contractNote = `Als Entwurf in deinen Verträgen angelegt: ${client}.`;
    } else {
      contractNote = "Für einen Vertrags-Entwurf fehlen Kunde oder Monatspreis. Das Dokument ist gespeichert.";
    }
  }

  await putJson(docPath(session.email, doc.id), doc);
  return NextResponse.json({ doc, contractNote }, { status: existing ? 200 : 201 });
}

export async function DELETE(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!ID.test(id)) return NextResponse.json({ error: "Dokument nicht gefunden." }, { status: 404 });
  const existing = await getJson<SavedDoc>(docPath(session.email, id));
  if (!existing) return NextResponse.json({ error: "Dokument nicht gefunden." }, { status: 404 });
  await deleteJson(docPath(session.email, id));
  return NextResponse.json({ ok: true });
}
