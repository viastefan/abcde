import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { addInspection, listInspections } from "@/lib/inspections";
import { notifyUser } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import type { ConditionLevel, Inspection, InspectionArea, JobSite } from "@/lib/types";

/**
 * Kontrollen / Rundgänge / Abnahmen.
 * Sichtbarkeit (strikt getrennt):
 *  - Admin (Firmen-Inhaber): alle Kontrollen + alle Objekte seiner Firma.
 *  - Client (Auftraggeber): nur Objekte, die ihm zugeordnet sind
 *    (JobSite.clientEmail), plus die Kontrollen zu diesen Objekten und
 *    seine eigenen Einträge.
 *  - Mitarbeiter: kein Zugriff (ihre Abschluss-Bewertung hängt an der
 *    Schicht selbst, nicht an der Kontrolle).
 */

const CONDITIONS: ConditionLevel[] = ["leicht", "normal", "stark"];

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

type Gate =
  | { error: NextResponse }
  | {
      error?: undefined;
      user: NonNullable<Awaited<ReturnType<typeof currentUser>>>;
      me: NonNullable<Awaited<ReturnType<typeof findUser>>>;
      company: Awaited<ReturnType<typeof companyOfUser>>;
      isOwner: boolean;
      isClient: boolean;
      sites: JobSite[];
    };

async function gate(): Promise<Gate> {
  const user = await currentUser();
  if (!user) return { error: NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 }) };
  const me = await findUser(user.email);
  if (!me) return { error: NextResponse.json({ error: "Konto nicht gefunden." }, { status: 404 }) };
  const company = await companyOfUser(me);
  if (!company) {
    return { user, me, company: null, isOwner: false, isClient: false, sites: [] };
  }
  const isOwner = company.ownerEmail === user.email.toLowerCase();
  const isClient = !isOwner && me.memberRole === "client" && me.companyId === company.id;
  const allSites = company.sites || [];
  const sites = isOwner
    ? allSites
    : isClient
      ? allSites.filter((s) => s.clientEmail === user.email.toLowerCase())
      : [];
  return { user, me, company, isOwner, isClient, sites };
}

export async function GET() {
  const g = await gate();
  if (g.error) return g.error;
  if (!g.company) {
    return NextResponse.json({ inspections: [], sites: [], isOwner: false, isClient: false, noCompany: true });
  }
  if (!g.isOwner && !g.isClient) {
    return NextResponse.json(
      { error: "Kontrollen sind Sache von Admin und Auftraggeber — deine Schicht-Abschlüsse stehen in deiner Woche." },
      { status: 403 },
    );
  }
  const all = await listInspections(g.company.id);
  const mySites = new Set(g.sites.map((s) => s.name));
  const visible = g.isOwner
    ? all
    : all.filter((i) => mySites.has(i.site) || i.byEmail === g.user!.email.toLowerCase());
  return NextResponse.json({
    inspections: visible,
    sites: g.sites.map((s) => ({ id: s.id, name: s.name, clientEmail: s.clientEmail })),
    isOwner: g.isOwner,
    isClient: g.isClient,
    noCompany: false,
  });
}

export async function POST(req: Request) {
  const g = await gate();
  if (g.error) return g.error;
  if (!g.company) return NextResponse.json({ error: "Keine Firma gefunden." }, { status: 400 });
  if (!g.isOwner && !g.isClient) {
    return NextResponse.json({ error: "Nur Admin und Auftraggeber tragen Kontrollen ein." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const site = cleanText(body.site, 80);
  if (!site) return NextResponse.json({ error: "Bitte ein Objekt angeben." }, { status: 400 });
  if (g.isClient && !g.sites.some((s) => s.name === site)) {
    return NextResponse.json({ error: "Dieses Objekt ist dir nicht zugeordnet." }, { status: 403 });
  }
  const rawAreas = Array.isArray(body.areas) ? body.areas : [];
  const areas: InspectionArea[] = [];
  for (const raw of rawAreas.slice(0, 24)) {
    const label = cleanText(raw?.label, 60);
    if (!label) continue;
    const condition = CONDITIONS.includes(raw?.condition) ? (raw.condition as ConditionLevel) : undefined;
    areas.push({ label, done: raw?.done === true, ...(condition ? { condition } : {}) });
  }
  if (areas.length === 0) {
    return NextResponse.json({ error: "Mindestens ein Bereich wird gebraucht." }, { status: 400 });
  }
  const photo =
    typeof body.photo === "string" && body.photo.startsWith("data:image/") && body.photo.length <= 2_000_000
      ? body.photo
      : undefined;
  const inspection: Inspection = {
    id: randomUUID(),
    companyId: g.company.id,
    byEmail: g.user!.email.toLowerCase(),
    byName: g.user!.name,
    byRole: g.isOwner ? "admin" : "client",
    site,
    at: new Date().toISOString(),
    areas,
    ...(cleanText(body.note, 500) ? { note: cleanText(body.note, 500) } : {}),
    ...(photo ? { photo } : {}),
  };
  await addInspection(g.company.id, inspection);
  const doneCount = areas.filter((a) => a.done).length;
  await recordAudit({
    actorEmail: g.user!.email,
    actorName: g.user!.name,
    targetEmail: g.company.ownerEmail,
    action: "inspection.create",
    summary: `${g.isOwner ? "Rundgang" : "Kontrolle"} „${site}": ${doneCount}/${areas.length} Bereiche erledigt.`,
  });
  // Gegenseite erfährt es in der App: Client → Admin; Admin → Client des Objekts.
  if (g.isClient) {
    await notifyUser({
      userEmail: g.company.ownerEmail,
      companyId: g.company.id,
      kind: "inspection",
      title: `Neue Kontrolle: ${site}`,
      body: `${g.user!.name} hat „${site}" kontrolliert (${doneCount}/${areas.length} Bereiche erledigt).`,
    });
  } else {
    const siteInfo = (g.company.sites || []).find((s) => s.name === site);
    if (siteInfo?.clientEmail) {
      await notifyUser({
        userEmail: siteInfo.clientEmail,
        companyId: g.company.id,
        kind: "inspection",
        title: `Rundgang dokumentiert: ${site}`,
        body: `${g.user!.name} hat „${site}" begangen (${doneCount}/${areas.length} Bereiche erledigt).`,
      });
    }
  }
  return NextResponse.json({ inspection }, { status: 201 });
}
