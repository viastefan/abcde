import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { locationApproved } from "@/lib/location-consent";
import { effectiveVisibility } from "@/lib/location-visibility";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, listJson, putJson } from "@/lib/store";
import type { LivePosition, Shift } from "@/lib/types";

const posPath = (email: string) => `tmax/livepos/${encodeURIComponent(email.toLowerCase())}.json`;
const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;

async function activeShift(email: string): Promise<Shift | null> {
  const shifts = await listJson<Shift>(shiftPrefix(email));
  return shifts.find((s) => s.status === "running" || s.status === "paused") || null;
}

/**
 * Live-Standort (strikt Opt-in, Standard AUS): Positionen werden NUR
 * angenommen, solange der Mitarbeiter im Einsatz ist UND das Teilen in
 * seinen Einstellungen eingeschaltet hat. Beim Schicht beenden löscht die
 * Schicht-Route die Position; außerhalb der Schicht überträgt nichts.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(user.email);
  const company = me ? await companyOfUser(me) : null;
  const approved = await locationApproved(company?.id ?? null, user.email);
  const active = await activeShift(user.email);
  const position = active && approved ? await getJson<LivePosition>(posPath(user.email)) : null;
  // Stufe „Niemand" schaltet Live praktisch ab — die App sendet dann nichts.
  const visibleTo = effectiveVisibility(me?.locationVisibility, company?.defaultLocationVisibility);
  return NextResponse.json({
    optIn: Boolean(me?.liveLocationOptIn) && visibleTo !== "none",
    visibility: visibleTo,
    approved,
    active: active ? { label: active.label, startAt: active.startAt, status: active.status } : null,
    position,
  });
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(user.email);
  if (!me?.liveLocationOptIn) {
    return NextResponse.json({ error: "Live-Standort ist nicht eingeschaltet." }, { status: 403 });
  }
  // Admin-Freigabe ist Pflicht: Ohne genehmigte Freigabe der Firma wird
  // keine Position angenommen — das eigene Opt-in allein reicht nicht.
  const company = await companyOfUser(me);
  if (!(await locationApproved(company?.id ?? null, user.email))) {
    return NextResponse.json(
      { error: "Standort-Freigabe des Admins fehlt — Live-Standort bleibt aus." },
      { status: 403 },
    );
  }
  // Stufe „Niemand" (eigene Wahl): keine Live-Position annehmen.
  if (effectiveVisibility(me.locationVisibility, company?.defaultLocationVisibility) === "none") {
    return NextResponse.json({ error: "Dein Standort ist auf „Niemand“ gestellt — Live-Standort bleibt aus." }, { status: 403 });
  }
  const active = await activeShift(user.email);
  if (!active) {
    return NextResponse.json({ error: "Nicht im Einsatz — Live-Standort läuft nur während der Schicht." }, { status: 409 });
  }
  const body = await req.json().catch(() => ({}));
  const lat = Number(body.lat);
  const lng = Number(body.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return NextResponse.json({ error: "Position ungültig." }, { status: 400 });
  }
  const position: LivePosition = { lat, lng, at: new Date().toISOString(), label: active.label };
  await putJson(posPath(user.email), position);
  return NextResponse.json({ ok: true, position });
}

export async function DELETE() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  await deleteJson(posPath(user.email));
  return NextResponse.json({ ok: true });
}
