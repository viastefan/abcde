import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { siteMatchFor } from "@/lib/geo";
import { notifyUser } from "@/lib/notify";
import { leadsOf } from "@/lib/shift-request";
import { liveAllowed } from "@/lib/location-consent";
import { effectiveVisibility } from "@/lib/location-visibility";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, listJson, putJson, updateJson } from "@/lib/store";
import type { ReportShift } from "@/lib/shift-check-report";
import type { LivePosition, Shift } from "@/lib/types";

/** Erst ab so vielen Minuten außerhalb gibt es den Hinweis; so viel Luft über dem Radius (GPS springt). */
const AWAY_MIN = Number(process.env.SCHIFTA_AWAY_MIN) >= 0 && process.env.SCHIFTA_AWAY_MIN ? Number(process.env.SCHIFTA_AWAY_MIN) : 5;
const AWAY_SLACK_M = 100;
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
  const approved = await liveAllowed(company?.id ?? null, { email: user.email, role: me?.role });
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
  if (!(await liveAllowed(company?.id ?? null, { email: user.email, role: me?.role }))) {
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
  // Wo ist die Person gemessen am Objekt? (Stefan, 22.12.2026: wer daheim startet oder das Objekt verlässt,
  // soll bei der Leitung auffallen.) Erst nach AWAY_MIN Minuten durchgehend außerhalb gibt es EINEN Hinweis;
  // wer zurück ist, steht wieder ruhig da. Pausen zählen nicht: in der Pause darf man weggehen.
  const match = company ? siteMatchFor(company.sites, active.label, { lat, lng, at: position.at }) : null;
  if (match && company) {
    position.distanceM = match.distanceM;
    position.within = match.distanceM <= match.site.radiusM + AWAY_SLACK_M;
    if (!position.within && active.status === "running") {
      const before = await getJson<LivePosition>(posPath(user.email)).catch(() => null);
      const same = before && before.label === active.label && before.awaySince;
      position.awaySince = same ? before.awaySince : position.at;
      position.awayNotified = Boolean(same && before.awayNotified);
      if (!position.awayNotified && Date.now() - new Date(position.awaySince!).getTime() >= AWAY_MIN * 60_000) {
        position.awayNotified = true;
        // Bleibt an der Schicht: die Bestätigung für die Leitung nennt es später (lib/shift-check-report).
        const flag = { at: position.at, distanceM: match.distanceM };
        await updateJson<ReportShift>(`${shiftPrefix(user.email)}${active.id}.json`, (s) => (s ? { ...s, away: [...(s.away || []), flag].slice(-10) } : undefined)).catch(() => undefined);
        const km = match.distanceM >= 1000 ? `${(match.distanceM / 1000).toFixed(1).replace(".", ",")} km` : `${match.distanceM} m`;
        const mine = user.email.toLowerCase();
        for (const lead of (await leadsOf(company)).filter((e) => e !== mine)) {
          await notifyUser({
            userEmail: lead,
            companyId: company.id,
            kind: "geo.flag",
            title: "Nicht am Objekt",
            body: `${me.name} ist seit ${AWAY_MIN} Minuten ${km} von „${match.site.name}" entfernt. Die Schicht läuft weiter.`,
          }).catch(() => undefined);
        }
      }
    }
  }
  await putJson(posPath(user.email), position);
  return NextResponse.json({ ok: true, position });
}

export async function DELETE() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  await deleteJson(posPath(user.email));
  return NextResponse.json({ ok: true });
}
