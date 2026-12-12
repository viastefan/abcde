import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { deleteJson, listJson, putJson } from "@/lib/store";
import type { UserNote } from "@/lib/types";

/**
 * Persönliche Notizen (Stefan, 12.12.2026, 14:14 Uhr): Aus dem
 * Plus-Menü heraus eine Notiz festhalten — sie wird je Nutzer
 * gespeichert, im Menü wieder angezeigt und lässt sich dort löschen.
 * Kein Team-Feature: Notizen sind privat für den eigenen Account.
 */
const notePath = (email: string, id: string) =>
  `tmax/notes/${encodeURIComponent(email.toLowerCase())}/${id}.json`;
const notePrefix = (email: string) => `tmax/notes/${encodeURIComponent(email.toLowerCase())}/`;

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const notes = await listJson<UserNote>(notePrefix(user.email));
  notes.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return NextResponse.json({ notes });
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 1000) : "";
  if (!text) return NextResponse.json({ error: "Die Notiz ist leer." }, { status: 400 });
  const note: UserNote = {
    id: randomUUID(),
    userEmail: user.email.toLowerCase(),
    text,
    createdAt: new Date().toISOString(),
  };
  await putJson(notePath(user.email, note.id), note);
  return NextResponse.json({ note }, { status: 201 });
}

/** action: "delete" mit id — eigene Notiz löschen. */
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  if (String(body.action || "") !== "delete" || !id) {
    return NextResponse.json({ error: "Unbekannte Aktion." }, { status: 400 });
  }
  const notes = await listJson<UserNote>(notePrefix(user.email));
  if (!notes.some((n) => n.id === id)) {
    return NextResponse.json({ error: "Notiz nicht gefunden." }, { status: 404 });
  }
  await deleteJson(notePath(user.email, id));
  return NextResponse.json({ ok: true });
}
