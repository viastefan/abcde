import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfOwner, companyOfUser, adminCompanyOf } from "@/lib/company";
import { byokStatus, listApiTokens } from "@/lib/connectors";
import { berlinDateStr } from "@/lib/planist";
import { currentUser } from "@/lib/session";
import { matchSite } from "@/lib/geo";
import { locationApproved } from "@/lib/location-consent";
import { getJson, listJson } from "@/lib/store";
import type { LivePosition, ScheduleEntry, Shift, Task } from "@/lib/types";

/**
 * Teilnehmer-Reihen an der Begrüßung (Ansage Stefan, 11.12.2026):
 * Projekte = die Objekte/Einsätze von HEUTE, aus den echten Daten
 * (Dienstplan-Einträge + Schichten + Plan-Aufgaben für die
 * Objekt-Namen). ADMIN sieht je Projekt die Kreise der dort heute
 * arbeitenden Personen; MITARBEITER sehen nur ihr eigenes aktuelles
 * Projekt mit den Kollegen dort + Inhaber. Dazu die aktiven
 * Connectoren der Firma (nur wenn wirklich verbunden: aktiver
 * MCP-Zugriff = Claude/externe KI, eigener KI-Schlüssel = BYOK).
 */

const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;
const schedulePrefix = (email: string) => `tmax/schedule/${encodeURIComponent(email.toLowerCase())}/`;

type PersonLite = {
  name: string;
  email: string;
  avatarUrl?: string;
  memberRole?: string;
  isOwner: boolean;
  /** Läuft gerade eine Schicht? (Live-Punkt in den Projekt-Reihen.) */
  live?: boolean;
  /** Objekt der laufenden Schicht — sonst erstes Objekt von heute. */
  site?: string;
  /** Beginn der laufenden Schicht (ISO). */
  since?: string;
  /** Laufende Schicht gerade pausiert. */
  paused?: boolean;
  /** Wo gearbeitet wird — NUR für den Admin (wie in der Live-Ansicht):
   *  Live-Position bei Freigabe und frischer Übertragung, sonst der
   *  Start-Ort der Schicht, sonst die Adresse des Objekts. */
  geo?: { lat: number; lng: number; kind: "live" | "start" | "site" };
};
type ProjectRow = {
  key: string;
  name: string;
  startTime?: string;
  members: PersonLite[];
  connectors: { id: string; label: string }[];
};

function sameBerlinDay(iso: string, dateStr: string): boolean {
  return berlinDateStr(new Date(iso)) === dateStr;
}

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(user.email);
  if (!me) return NextResponse.json({ error: "Konto nicht gefunden." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ projects: [], isAdmin: false, company: null });
  if ((me.memberRole || "worker") === "client") {
    return NextResponse.json({ projects: [], isAdmin: false, company: { name: company.name } });
  }

  const today = berlinDateStr(new Date());
  const isOwner = company.ownerEmail === me.email.toLowerCase();
  const ownedCompany = await adminCompanyOf(me);
  const isAdmin = isOwner || (Boolean(ownedCompany) && ownedCompany?.id === company.id);

  const [memberUsers, ownerUser] = await Promise.all([
    companyMembers(company.id),
    findUser(company.ownerEmail),
  ]);
  const people: PersonLite[] = [
    ...(ownerUser
      ? [
          {
            name: ownerUser.name,
            email: ownerUser.email,
            avatarUrl: ownerUser.avatarUrl,
            memberRole: "admin",
            isOwner: true,
          } as PersonLite,
        ]
      : []),
    ...memberUsers
      .filter((m) => m.email.toLowerCase() !== company.ownerEmail)
      .map((m) => ({
        name: m.name,
        email: m.email,
        avatarUrl: m.avatarUrl,
        memberRole: m.memberRole || "worker",
        isOwner: false,
      })),
  ];
  const personByEmail = new Map(people.map((p) => [p.email.toLowerCase(), p]));

  // Objekt-Namen der heutigen Plan-Aufgaben (Einträge tragen nur planId).
  const allTasks = await listJson<Task>("tmax/tasks/");
  const siteByPlanId = new Map<string, string>();
  for (const t of allTasks) {
    if (t.companyId === company.id && t.planId && t.date === today) {
      siteByPlanId.set(t.planId, t.siteName || t.title);
    }
  }

  const projects = new Map<string, { name: string; startTime?: string; emails: Set<string> }>();
  const addTo = (name: string, email: string, startTime?: string) => {
    const key = name.trim().toLowerCase();
    if (!key) return;
    const cur = projects.get(key) || { name: name.trim(), emails: new Set<string>() };
    cur.emails.add(email.toLowerCase());
    if (startTime && (!cur.startTime || startTime < cur.startTime)) cur.startTime = startTime;
    projects.set(key, cur);
  };

  // PERFORMANCE (Stefan, 23:04 Uhr): Pro Person liefen zwei Blob-
  // Listen SERIELL (2×N Roundtrips nacheinander) — jetzt laden alle
  // Personen PARALLEL (addTo ist synchron/atomar, die Personen-
  // Objekte sind je Person eigen).
  await Promise.all(
    people.map(async (p) => {
      const [entriesAll, shifts] = await Promise.all([
        listJson<ScheduleEntry>(schedulePrefix(p.email)),
        listJson<Shift>(shiftPrefix(p.email)),
      ]);
      const entries = entriesAll.filter((e) => e.date === today);
      for (const e of entries) {
        const name = (e.planId && siteByPlanId.get(e.planId)) || e.label || e.title;
        addTo(name, p.email, e.startTime);
        if (!p.site && name) p.site = name;
      }
      for (const s of shifts) {
        const isActive = s.status === "running" || s.status === "paused";
        if (!isActive && !sameBerlinDay(s.startAt, today)) continue;
        if (s.label) addTo(s.label, p.email);
        // Live-Stand: laufende Schicht gewinnt — ihr Objekt ist der
        // aktuelle Arbeitsort der Person (Projekt-Reihen, Stefan 14:21).
        if (isActive) {
          p.live = true;
          p.since = s.startAt;
          p.paused = s.status === "paused";
          if (s.label) p.site = s.label;
          if (isAdmin) {
            const stored = p.email.toLowerCase() === me.email.toLowerCase() ? me : memberUsers.find((m) => m.email.toLowerCase() === p.email.toLowerCase()) || (ownerUser?.email.toLowerCase() === p.email.toLowerCase() ? ownerUser : null);
            let pos: LivePosition | null = null;
            if (stored?.liveLocationOptIn && (await locationApproved(company.id, p.email))) {
              pos = await getJson<LivePosition>(`tmax/livepos/${encodeURIComponent(p.email.toLowerCase())}.json`).catch(() => null);
              if (pos && Date.now() - new Date(pos.at).getTime() > 5 * 60 * 1000) pos = null;
            }
            const site = matchSite(company.sites, s.label);
            if (pos) p.geo = { lat: pos.lat, lng: pos.lng, kind: "live" };
            else if (s.startGeo) p.geo = { lat: s.startGeo.lat, lng: s.startGeo.lng, kind: "start" };
            else if (site) p.geo = { lat: site.lat, lng: site.lng, kind: "site" };
          }
        }
      }
    }),
  );

  // Connectoren der Firma — nur echte Verbindungen.
  const [tokens, byok] = await Promise.all([listApiTokens(company.id), byokStatus(me.email)]);
  const connectors: { id: string; label: string }[] = [];
  if (tokens.some((t) => !t.revokedAt)) connectors.push({ id: "claude", label: "Claude · externe KI" });
  if (byok.set) connectors.push({ id: "key", label: "Eigener KI-Schlüssel" });

  const myEmail = me.email.toLowerCase();
  const rows: ProjectRow[] = [...projects.entries()]
    .map(([key, p]) => {
      const members = [...p.emails]
        .map((e) => personByEmail.get(e))
        .filter((x): x is PersonLite => Boolean(x))
        .sort((a, b) => Number(b.isOwner) - Number(a.isOwner) || a.name.localeCompare(b.name));
      return { key, name: p.name, startTime: p.startTime, members, connectors };
    })
    .filter((row) => isAdmin || row.members.some((m) => m.email.toLowerCase() === myEmail))
    .sort((a, b) => (a.startTime || "99").localeCompare(b.startTime || "99") || a.name.localeCompare(b.name));

  // Mitarbeiter: Der Inhaber gehört immer zu ihrem Projekt dazu.
  if (!isAdmin && ownerUser) {
    for (const row of rows) {
      if (!row.members.some((m) => m.isOwner)) {
        const ownerLite = personByEmail.get(company.ownerEmail);
        if (ownerLite) row.members = [ownerLite, ...row.members];
      }
    }
  }

  return NextResponse.json({
    projects: rows,
    isAdmin,
    connectors,
    company: { name: company.name, industry: company.industry },
    team: people,
  });
}
