import { shiftsAt } from "@/lib/workdata";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { siteMatchFor } from "@/lib/geo";
import { getConsent, liveAllowed } from "@/lib/location-consent";
import { effectiveVisibility } from "@/lib/location-visibility";
import { currentUser } from "@/lib/session";
import { getJson, listJson } from "@/lib/store";
import { berlinDateStr } from "@/lib/planist";
import { breakMsTotal, netMs, type LivePosition, type Shift } from "@/lib/types";

const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;

/**
 * Admin-Live-Übersicht (Bündel 11): Wer ist GERADE im Einsatz — an
 * welchem Objekt, seit wann, mit welchem Start-Standort (Entfernung
 * zum Objekt + Bereichs-Status). Gezeigt werden Start-Punkte
 * (Start/Pause), kein Bewegungsverlauf — Standort gibt es in Stundello
 * nur im Moment des Schichtstarts.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (user.role !== "lead") {
    return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  }
  const me = await findUser(user.email);
  const company = me ? await companyOfUser(me) : null;
  if (!company) return NextResponse.json({ company: null, sites: [], live: [], hours: [] });

  const memberUsers = await companyMembers(company.id);
  const people = [
    ...(me
      ? [
          {
            name: me.name,
            email: me.email,
            avatarUrl: me.avatarUrl,
            memberRole: "admin" as string,
            isOwner: company.ownerEmail === me.email.toLowerCase(),
          },
        ]
      : []),
    ...memberUsers
      .filter((m) => m.email.toLowerCase() !== me?.email.toLowerCase())
      .map((m) => ({
        name: m.name,
        email: m.email,
        avatarUrl: m.avatarUrl,
        memberRole: m.memberRole || "worker",
        isOwner: company.ownerEmail === m.email.toLowerCase(),
      })),
  ];

  // Stunden-Summen je Mitarbeiter (heute / Woche / Monat, Berliner Tag —
  // dieselbe Zählweise wie Stundenzettel/Lohn, Bündel 8). Laufende
  // Schichten zählen bis jetzt mit.
  const now = new Date();
  const todayKey = berlinDateStr(now);
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const weekFrom = berlinDateStr(monday);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const weekTo = berlinDateStr(sunday);
  const monthKey = todayKey.slice(0, 7);

  const live = [];
  const hours = [];
  for (const person of people) {
    const shifts = await shiftsAt(company.id, person.email);
    let todayMs = 0;
    let weekMs = 0;
    let monthMs = 0;
    for (const s of shifts) {
      const day = berlinDateStr(s.startAt);
      const ms = netMs(s, now.getTime());
      if (day === todayKey) todayMs += ms;
      if (day >= weekFrom && day <= weekTo) weekMs += ms;
      if (day.startsWith(monthKey)) monthMs += ms;
    }
    hours.push({
      name: person.name,
      email: person.email,
      memberRole: person.memberRole,
      isOwner: person.isOwner,
      todayMinutes: Math.round(todayMs / 60000),
      weekMinutes: Math.round(weekMs / 60000),
      monthMinutes: Math.round(monthMs / 60000),
    });
    const active = shifts.find((s) => s.status === "running" || s.status === "paused");
    if (!active) continue;
    // Live-Position nur bei Opt-in + Admin-Freigabe + frischer Übertragung (≤ 5 Min).
    const storedUser = person.email === me?.email ? me : memberUsers.find((m) => m.email === person.email);
    let livePos = undefined;
    // Warum es keinen Live-Standort gibt: so sieht die Leitung, was fehlt, statt einer leeren Zeile.
    let liveWhy: "consent" | "asked" | "optin" | "hidden" | "stale" | undefined;
    // Stufe „Niemand": der Admin sieht nur den Start-Standort (Team-Paket).
    const visibility = effectiveVisibility(storedUser?.locationVisibility, company.defaultLocationVisibility);
    const approved = await liveAllowed(company.id, { email: person.email, role: storedUser?.role });
    if (storedUser?.liveLocationOptIn && visibility !== "none" && approved) {
      const pos = await getJson<LivePosition>(`tmax/livepos/${encodeURIComponent(person.email.toLowerCase())}.json`);
      if (pos && now.getTime() - new Date(pos.at).getTime() <= 5 * 60 * 1000) livePos = pos;
      else liveWhy = "stale";
    } else if (!approved) {
      // „asked": die Person hat selbst darum gebeten, die Leitung bestätigt nur (Stefan, 30.12.2026, 14:21).
      const c = await getConsent(company.id, person.email);
      liveWhy = c.status === "pending" && c.requestedByRole === "worker" ? "asked" : "consent";
    } else liveWhy = visibility === "none" ? "hidden" : "optin";
    const match = siteMatchFor(company.sites, active.label, active.startGeo);
    const openBreak = active.breaks?.find((b) => !b.endAt);
    live.push({
      name: person.name,
      email: person.email,
      avatarUrl: person.avatarUrl,
      memberRole: person.memberRole,
      isOwner: person.isOwner,
      status: active.status,
      startAt: active.startAt,
      label: active.label,
      startGeo: active.startGeo,
      site: match
        ? {
            name: match.site.name,
            address: match.site.address,
            distanceM: match.distanceM,
            radiusM: match.site.radiusM,
            within: match.within,
          }
        : undefined,
      breakStartedAt: openBreak?.startAt,
      breakGeo: openBreak?.startGeo,
      breakMinutes: Math.round(breakMsTotal(active) / 60000),
      livePos,
      liveWhy: person.email === me?.email ? undefined : liveWhy,
    });
  }
  live.sort((a, b) => a.startAt.localeCompare(b.startAt));

  return NextResponse.json({
    company: { id: company.id, name: company.name, industry: company.industry, ownerEmail: company.ownerEmail },
    sites: (company.sites || []).map((s) => ({
      id: s.id,
      name: s.name,
      address: s.address,
      lat: s.lat,
      lng: s.lng,
      radiusM: s.radiusM,
    })),
    live,
    hours,
  });
}
