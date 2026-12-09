import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { deleteJson, listJson, putJson } from "@/lib/store";
import type { GeoPoint, Shift } from "@/lib/types";

const shiftPath = (email: string, id: string) =>
  `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/${id}.json`;
const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;

function cleanGeo(input: unknown): GeoPoint | undefined {
  if (!input || typeof input !== "object") return undefined;
  const g = input as { lat?: unknown; lng?: unknown; accuracy?: unknown };
  if (typeof g.lat !== "number" || typeof g.lng !== "number") return undefined;
  // Nur physikalisch mögliche Werte übernehmen.
  if (!Number.isFinite(g.lat) || !Number.isFinite(g.lng)) return undefined;
  if (g.lat < -90 || g.lat > 90 || g.lng < -180 || g.lng > 180) return undefined;
  const accuracy =
    typeof g.accuracy === "number" && Number.isFinite(g.accuracy) && g.accuracy >= 0 && g.accuracy <= 100000
      ? g.accuracy
      : undefined;
  return { lat: g.lat, lng: g.lng, accuracy, at: new Date().toISOString() };
}

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const shifts = await listJson<Shift>(shiftPrefix(user.email));
  shifts.sort((a, b) => b.startAt.localeCompare(a.startAt));
  return NextResponse.json({ shifts });
}

/** Schicht starten. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const existing = await listJson<Shift>(shiftPrefix(user.email));
  if (existing.some((s) => s.status === "running" || s.status === "paused")) {
    return NextResponse.json({ error: "Es läuft schon eine Schicht." }, { status: 409 });
  }
  const now = new Date().toISOString();
  const shift: Shift = {
    id: randomUUID(),
    userEmail: user.email,
    status: "running",
    startAt: now,
    startGeo: cleanGeo(body.geo),
    breaks: [],
    label: typeof body.label === "string" && body.label.trim() ? body.label.trim().slice(0, 80) : undefined,
    createdAt: now,
  };
  await putJson(shiftPath(user.email, shift.id), shift);
  return NextResponse.json({ shift }, { status: 201 });
}

/** pause | resume | stop | edit | delete */
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const action = String(body.action || "");
  const shifts = await listJson<Shift>(shiftPrefix(user.email));
  const shift = shifts.find((s) => s.id === id);
  if (!shift) return NextResponse.json({ error: "Schicht nicht gefunden." }, { status: 404 });
  const now = new Date().toISOString();

  if (action === "delete") {
    await deleteJson(shiftPath(user.email, shift.id));
    return NextResponse.json({ ok: true });
  }
  if (action === "edit") {
    // Ort/Kunde und Notiz korrigieren (z. B. Tippfehler, vergessene Notiz).
    const label = cleanText(body.label, 80);
    const note = cleanText(body.note, 500);
    if (label !== undefined) shift.label = label;
    if (typeof body.label === "string" && !body.label.trim()) shift.label = undefined;
    if (note !== undefined) shift.note = note;
    if (typeof body.note === "string" && !body.note.trim()) shift.note = undefined;
    await putJson(shiftPath(user.email, shift.id), shift);
    return NextResponse.json({ shift });
  }

  if (action === "pause" && shift.status === "running") {
    shift.status = "paused";
    shift.breaks.push({ id: randomUUID(), startAt: now });
  } else if (action === "resume" && shift.status === "paused") {
    shift.status = "running";
    const open = shift.breaks.find((b) => !b.endAt);
    if (open) open.endAt = now;
  } else if (action === "stop" && (shift.status === "running" || shift.status === "paused")) {
    const open = shift.breaks.find((b) => !b.endAt);
    if (open) open.endAt = now;
    shift.status = "done";
    shift.endAt = now;
    shift.endGeo = cleanGeo(body.geo);
    if (typeof body.note === "string" && body.note.trim()) shift.note = body.note.trim().slice(0, 500);
  } else {
    return NextResponse.json({ error: "Aktion passt nicht zum Schicht-Status." }, { status: 400 });
  }
  await putJson(shiftPath(user.email, shift.id), shift);
  return NextResponse.json({ shift });
}
