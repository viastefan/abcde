import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { fileMeta, isId } from "@/lib/chat-files";
import { companyOfUser } from "@/lib/company";
import { storeDocument } from "@/lib/documents";
import {
  afterNoteCreate,
  cleanInput,
  editable,
  filterNotes,
  getNote,
  listNotes,
  notePath,
  patchNote,
  pendingHandovers,
  saveNewNote,
  runningShiftOf,
  type TeamNote,
} from "@/lib/notes";
import { notifyUser } from "@/lib/notify";
import { recordDigest, recordProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { deleteJson, listJson } from "@/lib/store";
import type { StoredUser, UserNote } from "@/lib/types";

/**
 * Notizen (Master-Prompt „Notiz schreiben", 13.12.2026) — lib/notes.ts.
 *
 *  GET   ?site=&siteId=&kind=&from=&to=&q=&open=1&shift=&task=&handover=<Objekt>
 *        Firmen-Notizen (nur eigenes Team, Clients ausgeschlossen),
 *        dazu die alten persönlichen Notizen des Kontos (legacy).
 *  POST  neue Notiz (Text, Art, Bezug, optional Foto als Data-URL,
 *        Standort nur bei Schicht-Bezug, writtenAt bei Offline-Sync).
 *  PATCH action: edit | delete (Verfasser, 15 Min.) · hide | resolve
 *        (Admin, mit Audit) · read (Übergabe gelesen) · legacy-delete.
 */

const legacyPrefix = (email: string) => `tmax/notes/${encodeURIComponent(email.toLowerCase())}/`;

async function ctx() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  const isAdmin = Boolean(company && me.role === "lead" && company.ownerEmail === me.email.toLowerCase());
  const isClient = !isAdmin && (me.memberRole || "worker") === "client";
  return { me, company, isAdmin, isClient };
}

function view(n: TeamNote, me: StoredUser) {
  return { ...n, canEdit: editable(n, me.email) };
}

export async function GET(req: Request) {
  const c = await ctx();
  if ("error" in c) return c.error;
  const { me, company, isAdmin, isClient } = c;
  const legacy = (await listJson<UserNote>(legacyPrefix(me.email))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!company || isClient) return NextResponse.json({ notes: [], legacy, isAdmin: false, sites: [] });
  const url = new URL(req.url);
  const p = (k: string) => url.searchParams.get(k) || undefined;
  const all = await listNotes(company.id);
  const handover = p("handover");
  if (handover) {
    return NextResponse.json({ notes: pendingHandovers(all, handover, me.email).map((n) => view(n, me)) });
  }
  const notes = filterNotes(all, {
    siteId: p("siteId"),
    siteName: p("site"),
    kind: p("kind"),
    from: p("from"),
    to: p("to"),
    q: p("q"),
    openDamage: p("open") === "1",
    shiftId: p("shift"),
    taskId: p("task"),
    includeHidden: isAdmin && p("hidden") === "1",
  }).slice(0, 200);
  return NextResponse.json({
    notes: notes.map((n) => view(n, me)),
    legacy,
    isAdmin,
    sites: (company.sites || []).map((s) => ({ id: s.id, name: s.name })),
  });
}

export async function POST(req: Request) {
  const c = await ctx();
  if ("error" in c) return c.error;
  const { me, company, isClient } = c;
  if (!company) {
    return NextResponse.json({ error: "Notizen gehören zu einer Firma — lege zuerst eine an oder tritt einer bei." }, { status: 400 });
  }
  if (isClient) return NextResponse.json({ error: "Nicht erlaubt." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  let photoUrl: string | undefined;
  if (typeof body.photo === "string" && body.photo.startsWith("data:image/")) {
    const stored = await storeDocument(company.id, body.photo);
    if (!stored) return NextResponse.json({ error: "Das Foto ließ sich nicht speichern (Bild bis 4 MB)." }, { status: 400 });
    photoUrl = stored.fileUrl;
  }
  // Video: nur ein eigenes, als Notiz-Video hochgeladenes.
  let video: TeamNote["video"];
  if (body.videoId) {
    const vm = typeof body.videoId === "string" && isId(body.videoId) ? await fileMeta(company.id, body.videoId) : null;
    if (!vm || vm.owner !== me.email.toLowerCase() || vm.toEmail !== "note" || !vm.type.startsWith("video/"))
      return NextResponse.json({ error: "Das Video ist nicht angekommen. Bitte noch einmal aufnehmen." }, { status: 400 });
    video = { id: vm.id, name: vm.name, type: vm.type, size: vm.size };
  }
  // Besonderheit ohne Bezug: an die laufende Schicht hängen (und deren Objekt).
  let ref = body.ref;
  if (body.kind === "besonderheit" && !(ref && typeof ref === "object" && (ref as { type?: string }).type && (ref as { type?: string }).type !== "allgemein")) {
    const run = await runningShiftOf(me.email);
    if (run) ref = { type: "schicht", id: run.id, label: run.label, siteName: (ref as { siteName?: string } | undefined)?.siteName || run.label };
  }
  const result = cleanInput({ ...body, ref, photoUrl, video }, (company.sites || []).map((s) => ({ id: s.id, name: s.name })));
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
  const note = await saveNewNote(company.id, { email: me.email, name: me.name }, result.value);
  await afterNoteCreate(company, me, note);
  return NextResponse.json({ note: view(note, me) }, { status: 201 });
}

export async function PATCH(req: Request) {
  const c = await ctx();
  if ("error" in c) return c.error;
  const { me, company, isAdmin, isClient } = c;
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const id = String(body.id || "");

  const legacyDelete = async () => {
    const list = await listJson<UserNote>(legacyPrefix(me.email));
    if (!list.some((n) => n.id === id)) return false;
    await deleteJson(`${legacyPrefix(me.email)}${id}.json`);
    return true;
  };
  if (action === "legacy-delete") {
    return (await legacyDelete())
      ? NextResponse.json({ ok: true })
      : NextResponse.json({ error: "Notiz nicht gefunden." }, { status: 404 });
  }

  if (!company || isClient) {
    if (action === "delete" && (await legacyDelete())) return NextResponse.json({ ok: true });
    return NextResponse.json({ error: "Nicht erlaubt." }, { status: 403 });
  }
  const note = await getNote(company.id, id);
  if (!note) {
    if (action === "delete" && (await legacyDelete())) return NextResponse.json({ ok: true });
    return NextResponse.json({ error: "Notiz nicht gefunden." }, { status: 404 });
  }
  const log = (kind: "note.edit" | "note.delete" | "note.hide" | "note.resolve", summary: string, digest?: string) =>
    Promise.all([
      recordProtocol(company.id, { kind, actorEmail: me.email, actorName: me.name, summary, refType: "note", refId: note.id, digest }).catch(() => undefined),
      recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: note.authorEmail, action: kind, summary }).catch(() => undefined),
    ]);

  const notMine = note.authorEmail !== me.email.toLowerCase();
  if ((action === "edit" || action === "delete") && notMine) {
    return NextResponse.json({ error: "Nur wer die Notiz geschrieben hat, kann sie ändern." }, { status: 403 });
  }

  if (action === "edit") {
    if (!editable(note, me.email)) {
      return NextResponse.json({ error: "Bearbeiten geht nur 15 Minuten lang — schreib eine Ergänzung." }, { status: 403 });
    }
    const text = typeof body.text === "string" ? body.text.trim().slice(0, 2000) : "";
    if (!text) return NextResponse.json({ error: "Die Notiz ist leer." }, { status: 400 });
    const updated = await patchNote(company.id, id, (n) => ({ ...n, text, editedAt: new Date().toISOString() }));
    await log("note.edit", `Notiz bearbeitet: ${text.slice(0, 80)}`, recordDigest({ text, kind: note.kind, ref: note.ref }));
    return NextResponse.json({ note: updated ? view(updated, me) : null });
  }

  if (action === "delete") {
    if (!editable(note, me.email)) {
      return NextResponse.json({ error: "Löschen geht nur 15 Minuten lang — danach gehört die Notiz zum Verlauf." }, { status: 403 });
    }
    await deleteJson(notePath(company.id, id));
    await log("note.delete", `Notiz im Bearbeitungsfenster gelöscht: ${note.text.slice(0, 80)}`);
    return NextResponse.json({ ok: true });
  }

  if (action === "hide") {
    if (!isAdmin) return NextResponse.json({ error: "Ausblenden darf nur der Admin." }, { status: 403 });
    const hidden = body.undo === true ? undefined : new Date().toISOString();
    await patchNote(company.id, id, (n) => ({ ...n, hiddenAt: hidden, hiddenBy: hidden ? me.email.toLowerCase() : undefined }));
    await log("note.hide", `${hidden ? "Notiz ausgeblendet" : "Notiz wieder eingeblendet"} (von ${note.authorName}): ${note.text.slice(0, 60)}`);
    return NextResponse.json({ ok: true });
  }

  if (action === "resolve") {
    if (!isAdmin) return NextResponse.json({ error: "Als behoben markiert der Admin." }, { status: 403 });
    if (note.kind !== "schaden" || note.damage?.status !== "offen") {
      return NextResponse.json({ error: "Dieser Schaden ist nicht offen." }, { status: 400 });
    }
    const resolveNote = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 500) : undefined;
    const at = new Date().toISOString();
    const updated = await patchNote(company.id, id, (n) => ({
      ...n,
      damage: { status: "behoben", resolvedAt: at, resolvedBy: me.email.toLowerCase(), resolvedByName: me.name, resolveNote },
    }));
    await log("note.resolve", `Schaden behoben${note.ref.siteName ? ` (${note.ref.siteName})` : ""}${resolveNote ? `: ${resolveNote.slice(0, 60)}` : ""}`);
    if (note.authorEmail !== me.email.toLowerCase()) {
      await notifyUser({
        userEmail: note.authorEmail,
        companyId: company.id,
        kind: "note.damage",
        title: "Schaden behoben",
        body: `Dein Schaden${note.ref.siteName ? ` an ${note.ref.siteName}` : ""} wurde als behoben markiert.${resolveNote ? ` ${resolveNote}` : ""}`,
      }).catch(() => undefined);
    }
    return NextResponse.json({ note: updated ? view(updated, me) : null });
  }

  if (action === "read") {
    if (note.kind !== "uebergabe") return NextResponse.json({ error: "Nur Übergaben werden als gelesen markiert." }, { status: 400 });
    await patchNote(company.id, id, (n) => {
      const readBy = n.handover?.readBy || [];
      if (readBy.some((r) => r.email === me.email.toLowerCase())) return undefined;
      return { ...n, handover: { readBy: [...readBy, { email: me.email.toLowerCase(), name: me.name, at: new Date().toISOString() }] } };
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
