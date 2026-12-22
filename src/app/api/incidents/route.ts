import { randomUUID } from "crypto";
import { clientStop } from "@/lib/client-gate";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { incidentPath, listIncidents } from "@/lib/incidents";
import { notifyUser } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import { getJson, putJson } from "@/lib/store";
import {
  INCIDENT_CARE,
  INCIDENT_KINDS,
  INCIDENT_KIND_LABELS,
  INCIDENT_SEVERITIES,
  INCIDENT_STATUS,
  INCIDENT_STATUS_LABELS,
  type Incident,
  type IncidentCare,
  type IncidentKind,
  type IncidentSeverity,
  type IncidentStatus,
} from "@/lib/types";

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  return { session, me, company };
}

const mine = (i: Incident, email: string) => i.userEmail.toLowerCase() === email.toLowerCase();

/** Liste (Leitung: alle der Firma, sonst die eigenen) ohne Fotos; mit ?id= eine Meldung samt Fotos. */
export async function GET(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ company: null, incidents: [] });
  const lead = me.role === "lead";
  const id = new URL(req.url).searchParams.get("id");
  if (id) {
    const one = await getJson<Incident>(incidentPath(company.id, id));
    if (!one || (!lead && !mine(one, me.email))) return NextResponse.json({ error: "Meldung nicht gefunden." }, { status: 404 });
    return NextResponse.json({ incident: one });
  }
  const all = await listIncidents(company.id);
  const incidents = (lead ? all : all.filter((i) => mine(i, me.email))).map(({ photos, ...rest }) => ({
    ...rest,
    photoCount: photos?.length || 0,
  }));
  return NextResponse.json({
    company: { id: company.id, name: company.name },
    me: { email: me.email, name: me.name, role: me.role },
    incidents,
  });
}

/** Unfall oder Beinahe-Unfall melden. */
export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) {
    return NextResponse.json({ error: "Meldungen laufen über deine Firma — tritt zuerst einer bei oder lege eine an." }, { status: 400 });
  }
  // Auftraggeber gehören nicht zum Team (lib/client-gate).
  const stop = clientStop(me, company);
  if (stop) return stop;
  const body = await req.json().catch(() => ({}));
  const description = cleanText(body.description, 2000);
  if (!description) return NextResponse.json({ error: "Beschreibe kurz, was passiert ist." }, { status: 400 });
  const kind: IncidentKind = (INCIDENT_KINDS as readonly string[]).includes(body.kind) ? body.kind : "unfall";
  const severity: IncidentSeverity = (INCIDENT_SEVERITIES as readonly string[]).includes(body.severity) ? body.severity : "leicht";
  const care: IncidentCare = (INCIDENT_CARE as readonly string[]).includes(body.care) ? body.care : "keine";
  let occurredAt = new Date().toISOString();
  if (typeof body.occurredAt === "string") {
    const t = Date.parse(body.occurredAt);
    // Nicht in der Zukunft (5 Minuten Uhren-Toleranz), nicht älter als ein Jahr.
    if (Number.isFinite(t) && t <= Date.now() + 5 * 60_000 && t >= Date.now() - 366 * 86_400_000) occurredAt = new Date(t).toISOString();
  }
  const want = cleanText(body.siteName, 120)?.toLowerCase();
  const siteName = want ? (company.sites || []).find((s) => s.name.trim().toLowerCase() === want)?.name || cleanText(body.siteName, 120) : undefined;
  const photos = (Array.isArray(body.photos) ? body.photos : [])
    .filter((p: unknown): p is string => typeof p === "string" && p.startsWith("data:image/") && p.length <= 2_500_000)
    .slice(0, 4);
  const incident: Incident = {
    id: randomUUID(),
    companyId: company.id,
    userEmail: me.email.toLowerCase(),
    userName: me.name,
    kind,
    occurredAt,
    ...(siteName ? { siteName } : {}),
    ...(cleanText(body.place, 160) ? { place: cleanText(body.place, 160) } : {}),
    description,
    ...(cleanText(body.injury, 200) ? { injury: cleanText(body.injury, 200) } : {}),
    severity,
    care,
    ...(cleanText(body.careName, 160) ? { careName: cleanText(body.careName, 160) } : {}),
    ...(body.unfit === true ? { unfit: true } : {}),
    ...(cleanText(body.witnesses, 300) ? { witnesses: cleanText(body.witnesses, 300) } : {}),
    ...(cleanText(body.insurance, 160) ? { insurance: cleanText(body.insurance, 160) } : {}),
    ...(photos.length ? { photos } : {}),
    status: "neu",
    createdAt: new Date().toISOString(),
  };
  await putJson(incidentPath(company.id, incident.id), incident);
  const label = INCIDENT_KIND_LABELS[kind];
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "incident.create",
    summary: `${label} gemeldet${siteName ? ` (${siteName})` : ""}, Schwere: ${severity}${care !== "keine" ? `, Versorgung: ${care}` : ""}${photos.length ? `, ${photos.length} Foto(s)` : ""}`,
  });
  // Die ganze Leitung erfährt es sofort — Eigentümer und alle Admins, nicht die meldende Person selbst.
  const members = await companyMembers(company.id);
  const leads = new Set<string>([company.ownerEmail.toLowerCase(), ...members.filter((m) => m.role === "lead").map((m) => m.email.toLowerCase())]);
  leads.delete(me.email.toLowerCase());
  const serious = severity !== "leicht" || care === "arzt" || care === "krankenhaus" || incident.unfit;
  for (const email of leads) {
    await notifyUser({
      userEmail: email,
      companyId: company.id,
      kind: "incident.new",
      title: `${serious ? "Wichtig: " : ""}${label} von ${me.name}${siteName ? ` – ${siteName}` : ""}`,
      body: `${description.slice(0, 180)}${incident.injury ? ` Verletzung: ${incident.injury}.` : ""}${incident.care !== "keine" ? ` Versorgung: ${incident.care === "krankenhaus" ? "Krankenhaus" : incident.care === "arzt" ? "Arzt" : "Erste Hilfe"}.` : ""}${incident.unfit ? " Arbeitsunfähig." : ""}`,
    });
  }
  const { photos: _p, ...lean } = incident;
  void _p;
  return NextResponse.json({ incident: { ...lean, photoCount: photos.length } }, { status: 201 });
}

/** Leitung setzt Stand und Notiz (z. B. Aktenzeichen der Versicherung). */
export async function PATCH(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const found = id ? await getJson<Incident>(incidentPath(company.id, id)) : null;
  if (!found) return NextResponse.json({ error: "Meldung nicht gefunden." }, { status: 404 });
  const status: IncidentStatus = (INCIDENT_STATUS as readonly string[]).includes(body.status) ? body.status : found.status;
  const note = typeof body.adminNote === "string" ? body.adminNote.trim().slice(0, 600) : found.adminNote;
  const changed = status !== found.status;
  const updated: Incident = {
    ...found,
    status,
    ...(note ? { adminNote: note } : { adminNote: undefined }),
    statusBy: me.email,
    statusAt: new Date().toISOString(),
  };
  await putJson(incidentPath(company.id, id), updated);
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: found.userEmail,
    action: "incident.status",
    summary: `${INCIDENT_KIND_LABELS[found.kind]} von ${found.userName}: ${INCIDENT_STATUS_LABELS[status]}${note ? ` (Notiz: ${note.slice(0, 80)})` : ""}`,
  });
  if (changed && found.userEmail.toLowerCase() !== me.email.toLowerCase()) {
    await notifyUser({
      userEmail: found.userEmail,
      companyId: company.id,
      kind: "incident.status",
      title: `Deine Unfallmeldung: ${INCIDENT_STATUS_LABELS[status]}`,
      body: `Die Leitung hat deine Meldung („${found.description.slice(0, 80)}") auf „${INCIDENT_STATUS_LABELS[status]}" gesetzt.${note ? ` Hinweis: ${note}` : ""}`,
    });
  }
  const { photos, ...lean } = updated;
  return NextResponse.json({ incident: { ...lean, photoCount: photos?.length || 0 } });
}
