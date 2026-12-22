import { shiftsAt } from "@/lib/workdata";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser, leadsCompany } from "@/lib/company";
import { awardSafe, gameSettings } from "@/lib/game";
import { berlinDateStr } from "@/lib/planist";
import { getRooms } from "@/lib/rooms";
import { putJson } from "@/lib/store";
import { suggestTaskIcon } from "@/lib/taskicons";
import { addInspection, listInspections } from "@/lib/inspections";
import { notifyUser } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import { CONDITION_LABELS, type Company, type ConditionLevel, type Inspection, type InspectionArea, type JobSite, type Task } from "@/lib/types";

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
  if (!user) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(user.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  if (!company) {
    return { user, me, company: null, isOwner: false, isClient: false, sites: [] };
  }
  // Inhaberin oder eingeladener Admin: beide tragen Rundgänge ein und sehen alle Kontrollen.
  const isOwner = leadsCompany(me, company);
  const isClient = !isOwner && me.memberRole === "client" && me.companyId === company.id;
  const allSites = company.sites || [];
  const sites = isOwner
    ? allSites
    : isClient
      ? allSites.filter((s) => s.clientEmail === user.email.toLowerCase())
      : [];
  return { user, me, company, isOwner, isClient, sites };
}

/** Ohne eigene Räume am Objekt: diese Bereiche. */
const STANDARD = ["Eingang und Flur", "Büros", "Küche", "Sanitär", "Müll und Außenbereich"];

export async function GET(req: Request) {
  const g = await gate();
  if (g.error) return g.error;
  // Räume eines Objekts in der Reihenfolge ihrer Wichtigkeit.
  const want = new URL(req.url).searchParams.get("areas");
  if (want !== null) {
    const s = g.company ? g.sites.find((x) => x.name === want) : undefined;
    if (!g.company || !s) return NextResponse.json({ error: "Objekt nicht gefunden." }, { status: 404 });
    const rooms = (await getRooms(g.company, { id: s.id, name: s.name }).catch(() => null))?.rooms || [];
    return NextResponse.json({ areas: rooms.length ? rooms.slice(0, 24).map((r) => r.name) : STANDARD });
  }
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
  if (!g.company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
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
  await rewardGoodInspection(g.company, inspection, doneCount / areas.length).catch(() => undefined);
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
  const task = g.isOwner && body.followUp === true ? await followUp(g.company, inspection, g.user!.email.toLowerCase()).catch(() => null) : null;
  return NextResponse.json({ inspection, ...(task ? { task } : {}) }, { status: 201 });
}

/** Was nacharbeiten heißt, wird eine Aufgabe für die Person, die zuletzt dort war. */
async function followUp(company: Company, i: Inspection, by: string) {
  const open = i.areas.filter((a) => !a.done);
  if (!open.length) return null;
  const site = i.site.trim().toLowerCase();
  const team = (await companyMembers(company.id)).filter((m) => (m.memberRole || "worker") !== "client");
  let who = { email: by, name: i.byName, at: 0 };
  for (const m of team) {
    for (const s of await shiftsAt(company.id, m.email)) {
      const at = Date.parse(s.endAt || s.startAt);
      if ((s.label || "").trim().toLowerCase() === site && at > who.at && at > Date.now() - 30 * 86_400_000) who = { email: m.email.toLowerCase(), name: m.name, at };
    }
  }
  const task: Task = {
    id: randomUUID(), companyId: company.id, title: `Nacharbeiten: ${i.site}`, forEmail: who.email, createdBy: by, siteName: i.site, date: berlinDateStr(i.at), priority: "hoch",
    ...(i.note ? { note: i.note.slice(0, 300) } : {}),
    areas: open.map((a) => ({ id: randomUUID(), label: a.label, icon: suggestTaskIcon(a.label), done: false, ...(a.condition ? { hint: CONDITION_LABELS[a.condition] } : {}) })),
    createdAt: i.at,
  };
  await putJson(`tmax/tasks/${task.id}.json`, task);
  if (who.email !== by) await notifyUser({ userEmail: who.email, companyId: company.id, kind: "handover.note", title: task.title, body: open.map((a) => a.label).join(", ") }).catch(() => undefined);
  return { id: task.id, name: who.name.split(" ")[0] };
}

/**
 * Belohnung (13.12.2026): Eine gute Kontrolle (Anteil erledigter Bereiche
 * ≥ Schwelle der Firma) bringt Punkte für alle, die dieses Objekt in den
 * 24 Stunden davor in einer abgeschlossenen Schicht gereinigt haben.
 * Vom Admin = „Gute Kontrolle", vom Auftraggeber = „Lob vom Kunden".
 * Einmal je Kontrolle und Person (idempotent).
 */
async function rewardGoodInspection(company: Company, inspection: Inspection, ratio: number) {
  const settings = await gameSettings(company.id);
  if (!settings.enabled || ratio < settings.inspectionMin) return;
  const site = inspection.site.trim().toLowerCase();
  const until = Date.parse(inspection.at);
  const from = until - 24 * 3600_000;
  const members = (await companyMembers(company.id)).filter((m) => (m.memberRole || "worker") !== "client");
  for (const m of members) {
    const shifts = await shiftsAt(company.id, m.email);
    const worked = shifts.some(
      (s) => s.status === "done" && s.endAt && (s.label || "").trim().toLowerCase() === site && Date.parse(s.endAt) >= from && Date.parse(s.endAt) <= until,
    );
    if (!worked) continue;
    await awardSafe({
      companyId: company.id,
      userEmail: m.email,
      kind: inspection.byRole === "client" ? "kunde" : "kontrolle",
      coins: 0,
      reason: inspection.byRole === "client" ? `Lob vom Kunden: ${inspection.site}` : `Gute Kontrolle: ${inspection.site}`,
      refId: inspection.id,
    });
  }
}
