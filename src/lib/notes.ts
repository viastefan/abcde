/**
 * Notizen als System (Master-Prompt „Notiz schreiben", 13.12.2026).
 *
 * Eine Notiz ist ein Ereignis mit Zusammenhang: Sie gehört zu einer
 * Schicht, einem Objekt, einer Aufgabe, einem Bereich oder allgemein
 * zum Team, steht im Verlauf (Schicht, Objekt, Übersicht) und hängt als
 * Ereignis in der Protokoll-Kette (Prüfsumme des Inhalts je Eintrag).
 *
 *  Arten:  hinweis · schaden (öffnet einen Punkt am Objekt, Admin wird
 *          benachrichtigt, „behoben" mit Rück-Notiz) · uebergabe (wird der
 *          nächsten Schicht am selben Objekt gezeigt, bis jemand sie als
 *          gelesen markiert) · frage.
 *  Regeln: Bearbeiten/Löschen nur durch den Verfasser innerhalb von
 *          15 Minuten (danach nur Ergänzung). Admins blenden aus — nie
 *          still: Ausblendung steht im Audit. Firmen strikt getrennt,
 *          Auftraggeber (Clients) haben keinen Zugriff.
 *
 * Diese Datei rechnet und speichert; Rechte prüft die Route anhand der
 * Session. Keine Modellaufrufe.
 */
import { randomUUID } from "crypto";
import { listJson, getJson, putJson, updateJson } from "./store";

export type NoteKind = "hinweis" | "schaden" | "uebergabe" | "frage" | "besonderheit";

/** Worum geht es bei einer Besonderheit (Stefan, 17.12.2026: Dreck, Kot, Schaden … in der Schicht melden). */
export const NOTE_TOPICS = ["verschmutzung", "schaden", "gefahr", "fund", "sonstiges"] as const;
export type NoteTopic = (typeof NOTE_TOPICS)[number];
export const NOTE_TOPIC_LABELS: Record<NoteTopic, string> = { verschmutzung: "Verschmutzung", schaden: "Schaden", gefahr: "Gefahr", fund: "Fund", sonstiges: "Sonstiges" };
export type NoteRefType = "schicht" | "objekt" | "aufgabe" | "bereich" | "allgemein";

export const NOTE_KINDS: { id: NoteKind; label: string }[] = [
  { id: "hinweis", label: "Hinweis" },
  { id: "schaden", label: "Schaden" },
  { id: "uebergabe", label: "Übergabe" },
  { id: "frage", label: "Frage" },
  { id: "besonderheit", label: "Besonderes" },
];

export type NoteRef = {
  type: NoteRefType;
  /** Schicht-, Aufgaben- oder Objekt-ID (je nach Typ). */
  id?: string;
  /** Bereich einer Aufgabe (Name). */
  area?: string;
  /** Objekt, zu dem die Notiz gehört (für Objekt-Verlauf, Schaden, Übergabe). */
  siteId?: string;
  siteName?: string;
  /** Anzeigename des Bezugs, z. B. Aufgabentitel. */
  label?: string;
};

export type TeamNote = {
  id: string;
  companyId: string;
  authorEmail: string;
  authorName: string;
  text: string;
  kind: NoteKind;
  ref: NoteRef;
  photoUrl?: string;
  /** Kurzes Video dazu: Abspielen über /api/devices/video?id= (Marke `note`). */
  video?: { id: string; name: string; type: string; size: number };
  /** Nur bei Besonderheiten: Art des Vorfalls. */
  topic?: NoteTopic;
  /** Nur bei Notizen aus einer laufenden Schicht: deren Standort-Kontext. */
  location?: { lat: number; lng: number };
  /** Gesetzt, wenn die Notiz per KI-Feld angelegt wurde. */
  viaAi?: boolean;
  createdAt: string;
  /** Offline geschrieben: ursprünglicher Zeitpunkt auf dem Gerät. */
  writtenAt?: string;
  editedAt?: string;
  hiddenAt?: string;
  hiddenBy?: string;
  damage?: { status: "offen" | "behoben"; resolvedAt?: string; resolvedBy?: string; resolvedByName?: string; resolveNote?: string };
  handover?: { readBy: { email: string; name: string; at: string }[] };
};

export const EDIT_WINDOW_MS = 15 * 60_000;

const prefix = (companyId: string) => `tmax/team-notes/${companyId}/`;
export const notePath = (companyId: string, id: string) => `${prefix(companyId)}${id}.json`;

export async function listNotes(companyId: string): Promise<TeamNote[]> {
  const all = await listJson<TeamNote>(prefix(companyId));
  return all
    .filter((n) => n && typeof n.id === "string")
    .sort((a, b) => (b.writtenAt || b.createdAt).localeCompare(a.writtenAt || a.createdAt));
}
export async function getNote(companyId: string, id: string) {
  return getJson<TeamNote>(notePath(companyId, id));
}

/** Darf der Verfasser noch bearbeiten/löschen? (Server-Uhr, ab Speicherung) */
export function editable(note: TeamNote, email: string, now = Date.now()): boolean {
  return note.authorEmail === email.toLowerCase() && !note.hiddenAt && now - Date.parse(note.createdAt) <= EDIT_WINDOW_MS;
}

export type NoteInput = {
  text: unknown;
  kind?: unknown;
  ref?: unknown;
  photoUrl?: string;
  video?: TeamNote["video"];
  topic?: unknown;
  location?: unknown;
  writtenAt?: unknown;
};

const KINDS = new Set<NoteKind>(["hinweis", "schaden", "uebergabe", "frage", "besonderheit"]);
const REFS = new Set<NoteRefType>(["schicht", "objekt", "aufgabe", "bereich", "allgemein"]);

/** Eingaben prüfen — dieselbe Validierung für Sheet, Schicht, Objekt, Aufgabe und KI. */
export function cleanInput(
  input: NoteInput,
  sites: { id: string; name: string }[],
): { ok: true; value: Omit<TeamNote, "id" | "companyId" | "authorEmail" | "authorName" | "createdAt"> } | { error: string } {
  let text = typeof input.text === "string" ? input.text.trim().slice(0, 2000) : "";
  if (!text && input.video) text = "Siehe Video";
  if (!text && input.photoUrl) text = "Siehe Foto";
  if (!text) return { error: "Die Notiz ist leer." };
  const kind: NoteKind = typeof input.kind === "string" && KINDS.has(input.kind as NoteKind) ? (input.kind as NoteKind) : "hinweis";
  const r = (input.ref && typeof input.ref === "object" ? input.ref : {}) as Record<string, unknown>;
  const type: NoteRefType = typeof r.type === "string" && REFS.has(r.type as NoteRefType) ? (r.type as NoteRefType) : "allgemein";
  const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
  const ref: NoteRef = { type, id: str(r.id, 80), area: str(r.area, 80), label: str(r.label, 120) };
  // Objekt nur aus der eigenen Firma (per ID oder Name) — nie ein fremdes.
  const siteId = str(r.siteId, 80);
  const siteName = str(r.siteName, 120);
  const site = sites.find((s) => s.id === siteId) || sites.find((s) => siteName && s.name.toLowerCase() === siteName.toLowerCase());
  if (site) {
    ref.siteId = site.id;
    ref.siteName = site.name;
  } else if (siteName && type !== "objekt") {
    ref.siteName = siteName;
  }
  if (type === "objekt" && !site) return { error: "Das Objekt gehört nicht zu deiner Firma." };
  if ((kind === "schaden" || kind === "uebergabe") && !ref.siteName) {
    return { error: kind === "schaden" ? "Ein Schaden braucht ein Objekt." : "Eine Übergabe braucht ein Objekt." };
  }
  const loc = input.location as { lat?: unknown; lng?: unknown } | undefined;
  const location =
    type === "schicht" && loc && typeof loc.lat === "number" && typeof loc.lng === "number" && Math.abs(loc.lat) <= 90 && Math.abs(loc.lng) <= 180
      ? { lat: loc.lat, lng: loc.lng }
      : undefined;
  // Offline-Zeitpunkt: nur Vergangenheit, höchstens 72 Stunden zurück.
  let writtenAt: string | undefined;
  if (typeof input.writtenAt === "string") {
    const t = Date.parse(input.writtenAt);
    if (Number.isFinite(t) && t <= Date.now() + 60_000 && Date.now() - t <= 72 * 3600_000) writtenAt = new Date(t).toISOString();
  }
  return {
    ok: true,
    value: {
      text,
      kind,
      ref,
      photoUrl: input.photoUrl,
      video: input.video,
      topic: kind === "besonderheit" && typeof input.topic === "string" && (NOTE_TOPICS as readonly string[]).includes(input.topic) ? (input.topic as NoteTopic) : kind === "besonderheit" ? "sonstiges" : undefined,
      location,
      writtenAt,
      damage: kind === "schaden" ? { status: "offen" } : undefined,
      handover: kind === "uebergabe" ? { readBy: [] } : undefined,
    },
  };
}

export async function saveNewNote(companyId: string, author: { email: string; name: string }, value: Omit<TeamNote, "id" | "companyId" | "authorEmail" | "authorName" | "createdAt">, viaAi = false) {
  const note: TeamNote = {
    ...value,
    id: randomUUID(),
    companyId,
    authorEmail: author.email.toLowerCase(),
    authorName: author.name,
    viaAi: viaAi || undefined,
    createdAt: new Date().toISOString(),
  };
  await putJson(notePath(companyId, note.id), note);
  return note;
}

export async function patchNote(companyId: string, id: string, fn: (n: TeamNote) => TeamNote | undefined) {
  return updateJson<TeamNote>(notePath(companyId, id), (cur) => (cur ? fn(cur) : undefined));
}

/** Übergaben für den nächsten Einsatz an einem Objekt: ungelesen, nicht vom Leser selbst, 14 Tage. */
export function pendingHandovers(notes: TeamNote[], siteName: string, email: string): TeamNote[] {
  const n = siteName.trim().toLowerCase();
  const since = Date.now() - 14 * 86400_000;
  const me = email.toLowerCase();
  return notes.filter(
    (x) =>
      x.kind === "uebergabe" &&
      !x.hiddenAt &&
      x.authorEmail !== me &&
      (x.ref.siteName || "").toLowerCase() === n &&
      Date.parse(x.createdAt) >= since &&
      !(x.handover?.readBy || []).some((r) => r.email === me),
  );
}

/** Filter der Notizen-Übersicht. */
export function filterNotes(
  notes: TeamNote[],
  f: { siteId?: string; siteName?: string; kind?: string; from?: string; to?: string; q?: string; openDamage?: boolean; shiftId?: string; taskId?: string; includeHidden?: boolean },
): TeamNote[] {
  const q = f.q?.trim().toLowerCase();
  return notes.filter((n) => {
    if (n.hiddenAt && !f.includeHidden) return false;
    if (f.siteId && n.ref.siteId !== f.siteId) return false;
    if (f.siteName && (n.ref.siteName || "").toLowerCase() !== f.siteName.toLowerCase()) return false;
    if (f.kind && n.kind !== f.kind) return false;
    if (f.shiftId && !(n.ref.type === "schicht" && n.ref.id === f.shiftId)) return false;
    if (f.taskId && !((n.ref.type === "aufgabe" || n.ref.type === "bereich") && n.ref.id === f.taskId)) return false;
    if (f.openDamage && !(n.kind === "schaden" && n.damage?.status === "offen")) return false;
    const day = (n.writtenAt || n.createdAt).slice(0, 10);
    if (f.from && day < f.from) return false;
    if (f.to && day > f.to) return false;
    if (q && !`${n.text} ${n.ref.siteName || ""} ${n.ref.label || ""} ${n.authorName}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

/** Folgen einer neuen Notiz: Protokoll-Kette, Audit, Schaden → Admin. (Auch für die KI.) */
export async function afterNoteCreate(
  company: { id: string; ownerEmail: string },
  me: { email: string; name: string },
  note: TeamNote,
): Promise<void> {
  const [{ recordAudit }, { notifyUser }, { recordDigest, recordProtocol }] = await Promise.all([
    import("./audit"),
    import("./notify"),
    import("./protocol"),
  ]);
  const where = note.ref.siteName ? ` · ${note.ref.siteName}` : "";
  await recordProtocol(company.id, {
    kind: "note.create",
    actorEmail: me.email,
    actorName: note.viaAi ? `${me.name} (per KI)` : me.name,
    summary: `Notiz (${note.kind})${where}: ${note.text.slice(0, 80)}`,
    refType: "note",
    refId: note.id,
    digest: recordDigest({ text: note.text, kind: note.kind, ref: note.ref, photoUrl: note.photoUrl, video: note.video?.id, topic: note.topic }),
  }).catch(() => undefined);
  await recordAudit({
    actorEmail: me.email,
    actorName: note.viaAi ? `${me.name} (per KI)` : me.name,
    targetEmail: me.email,
    action: "note.create",
    summary: `Notiz (${note.kind})${where}`,
  }).catch(() => undefined);
  if (note.kind === "besonderheit" && company.ownerEmail.toLowerCase() !== me.email.toLowerCase()) {
    await notifyUser({
      userEmail: company.ownerEmail,
      companyId: company.id,
      kind: "note.damage",
      title: `Besonderes${note.topic ? ` (${NOTE_TOPIC_LABELS[note.topic]})` : ""}${note.ref.siteName ? `: ${note.ref.siteName}` : ""}${note.video ? " mit Video" : note.photoUrl ? " mit Foto" : ""}`,
      body: `${me.name.split(" ")[0]}: ${note.text.slice(0, 200)}`,
    }).catch(() => undefined);
  }
  if (note.kind === "schaden" && company.ownerEmail !== me.email.toLowerCase()) {
    await notifyUser({
      userEmail: company.ownerEmail,
      companyId: company.id,
      kind: "note.damage",
      title: `Schaden gemeldet${note.ref.siteName ? `: ${note.ref.siteName}` : ""}`,
      body: `${me.name}: ${note.text.slice(0, 200)}`,
    }).catch(() => undefined);
  }
}

/** Die laufende Schicht einer Person (für Besonderheiten, die automatisch an die Schicht gehängt werden). */
export async function runningShiftOf(email: string): Promise<{ id: string; label?: string } | null> {
  const list = await listJson<{ id: string; status: string; label?: string; startAt: string }>(`tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`).catch(() => []);
  const open = list.filter((s) => s && (s.status === "running" || s.status === "paused")).sort((a, b) => b.startAt.localeCompare(a.startAt))[0];
  return open ? { id: open.id, label: open.label } : null;
}
