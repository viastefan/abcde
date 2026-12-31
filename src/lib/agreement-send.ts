/**
 * Vertrag prüfen und verschicken: ein Weg für „Dokumente" (api/agreements) und für die Einladung (J2, lib/anstellung).
 * Vertragsinhalte gehen nie an ein Sprachmodell.
 */
import { createHash, randomUUID } from "crypto";
import { digestOf, paperNote, saveAgreement, withoutSignLines, type Agreement, type AgreementSide } from "./agreements";
import { fileData, fileMeta, isId } from "./chat-files";
import { notifyUser } from "./notify";
import { recordProtocol } from "./protocol";
import type { Company } from "./types";

export type AgreementDraft = Pick<Agreement, "title" | "text" | "templateId" | "siteName" | "file" | "limited" | "terms">;
type Who = { email: string; name: string };

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Nur bei Befristetem: Art, Lohn, Stunden und Beginn, damit der Lohn nach der Unterschrift auf Papier stimmt. */
function cleanTerms(v: unknown): Agreement["terms"] {
  const t = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const rate = Number(t.hourlyRate), hours = Number(t.hoursPerWeek), kind = str(t.kind, 60), startDate = str(t.startDate, 10);
  if (!(rate > 0 && rate <= 500) || !kind) return undefined;
  return { hourlyRate: Math.round(rate * 100) / 100, kind, ...(hours > 0 && hours <= 60 ? { hoursPerWeek: hours } : {}), ...(/^\d{4}-\d{2}-\d{2}$/.test(startDate) ? { startDate } : {}) };
}

/** Eingaben prüfen: Text oder hochgeladenes PDF (`fileId`, nur die eigene Datei), dazu Objekt und „befristet". */
export async function readDraft(company: Company, owner: string, body: Record<string, unknown>): Promise<{ ok: true; draft: AgreementDraft } | { ok: false; error: string; status: number }> {
  const no = (error: string, status = 400) => ({ ok: false as const, error, status });
  const title = str(body.title, 140);
  if (!title) return no("Gib dem Vertrag einen Namen.");
  let file: Agreement["file"];
  if (body.fileId !== undefined) {
    const meta = isId(body.fileId) ? await fileMeta(company.id, body.fileId) : null;
    const data = meta && meta.owner === owner.toLowerCase() && meta.toEmail === "agreement" && meta.type === "application/pdf" ? await fileData(meta) : null;
    if (!meta || !data) return no("Die Datei kam nicht richtig an.");
    // Ohne Antwort auf „befristet?" wird nichts zum Unterschreiben verschickt.
    if (typeof body.limited !== "boolean") return no("Sag erst, ob der Vertrag befristet ist.");
    file = { id: meta.id, name: meta.name, sha: createHash("sha256").update(data).digest("hex") };
  }
  const text = file ? "Der Vertrag liegt als PDF bei." : withoutSignLines(typeof body.text === "string" ? body.text.slice(0, 40_000) : "");
  if (text.length < 20) return no("Der Text ist noch leer.");
  const siteName = str(body.siteName, 80).toLowerCase();
  const site = siteName ? (company.sites || []).find((s) => s.name.trim().toLowerCase() === siteName) : undefined;
  if (siteName && !site) return no("Dieses Objekt gibt es nicht.", 404);
  return { ok: true, draft: { title, text, templateId: str(body.templateId, 40) || undefined, siteName: site?.name, file, limited: body.limited === true ? true : undefined, terms: body.limited === true ? cleanTerms(body.terms) : undefined } };
}

/** Speichern, ins Protokoll schreiben, der anderen Seite Bescheid geben. `id` nur, wenn ein zweiter Lauf nichts doppelt anlegen darf. */
export async function sendAgreement(o: { id?: string; company: Company; from: AgreementSide; sender: Who; boss: Who; person: Agreement["person"]; draft: AgreementDraft; note?: string }): Promise<Agreement> {
  const now = new Date().toISOString();
  const lead = o.from === "company";
  const a: Agreement = {
    id: o.id || randomUUID(), companyId: o.company.id, companyName: o.company.name, ...o.draft,
    company: { email: o.boss.email.toLowerCase(), name: o.boss.name || o.company.name },
    person: o.person, version: 1, from: o.from, status: "open",
    steps: [{ at: now, email: o.sender.email, name: o.sender.name || o.sender.email, what: "sent", version: 1, note: o.note || undefined }],
    createdAt: now, updatedAt: now,
  };
  await saveAgreement(a);
  await recordProtocol(a.companyId, { kind: "agreement.send", actorEmail: o.sender.email, actorName: o.sender.name, summary: `Vertrag geschickt: ${a.title} an ${lead ? a.person.name : a.company.name}`, refType: "agreement", refId: a.id, digest: digestOf(a) });
  const to = lead ? a.person.email : a.company.email;
  if (to !== o.sender.email.toLowerCase()) {
    await notifyUser({
      userEmail: to, companyId: a.companyId, kind: "agreement", mail: true, from: o.sender.email, ref: { type: "agreement", id: a.id, email: to },
      title: `${o.sender.name || a.companyName} schickt dir einen Vertrag`,
      body: paperNote(a.title, a.text, a.limited) ? `${a.title}. Er braucht die Unterschrift auf Papier.` : `${a.title}. Lies ihn durch und unterschreibe direkt in der App.`,
    }).catch(() => undefined);
  }
  return a;
}
