import { randomUUID } from "crypto";
import { clientStop } from "@/lib/client-gate";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser, employersOf } from "@/lib/company";
import { withCrew } from "@/lib/crew";
import { berlinDateStr } from "@/lib/planist";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, listJson, putJson } from "@/lib/store";
import type { ScheduleEntry } from "@/lib/types";

const entryPath = (email: string, id: string) =>
  `tmax/schedule/${encodeURIComponent(email.toLowerCase())}/${id}.json`;
const entryPrefix = (email: string) => `tmax/schedule/${encodeURIComponent(email.toLowerCase())}/`;

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

function cleanDate(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

function cleanTime(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : undefined;
}

/** ?crew=1: dazu, wer am selben Einsatz mit mir arbeitet (nur der Kalender fragt danach). */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  let entries = await listJson<ScheduleEntry>(entryPrefix(user.email));
  entries.sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`));
  // Bei mehreren Arbeitgebern steht am Einsatz, für wen er ist.
  const me = await findUser(user.email);
  if (me && me.memberRole !== "client" && new URL(req.url).searchParams.get("crew") === "1") entries = await withCrew(me, entries, berlinDateStr(new Date())).catch(() => entries);
  if (me?.memberships?.length) {
    const names = new Map((await employersOf(me)).map((c) => [c.id, c.name]));
    return NextResponse.json({ entries: entries.map((e) => ({ ...e, employerName: names.get(e.companyId || me.homeCompanyId || "") })) });
  }
  return NextResponse.json({ entries });
}

/** Einsatz planen. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const date = cleanDate(body.date);
  const startTime = cleanTime(body.startTime);
  const title = cleanText(body.title, 120);
  if (!date || !startTime || !title) {
    return NextResponse.json({ error: "Datum, Startzeit und Titel werden gebraucht." }, { status: 400 });
  }
  const me = await findUser(user.email);
  const company = me ? await companyOfUser(me) : null;
  // Auftraggeber gehören nicht zum Team (lib/client-gate).
  const stop = clientStop(me, company);
  if (stop) return stop;
  const entry: ScheduleEntry = {
    id: randomUUID(),
    userEmail: user.email,
    ...(company ? { companyId: company.id } : {}),
    date,
    startTime,
    endTime: cleanTime(body.endTime),
    title,
    label: cleanText(body.label, 80),
    createdAt: new Date().toISOString(),
  };
  await putJson(entryPath(user.email, entry.id), entry);
  return NextResponse.json({ entry }, { status: 201 });
}

/** delete */
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  if (String(body.action || "") === "move" && id) {
    const date = cleanDate(body.date);
    const startTime = cleanTime(body.startTime);
    if (!date || !startTime) {
      return NextResponse.json({ error: "Datum und Startzeit werden gebraucht." }, { status: 400 });
    }
    const existing = await getJson<ScheduleEntry>(entryPath(user.email, id));
    if (!existing) return NextResponse.json({ error: "Eintrag nicht gefunden." }, { status: 404 });
    if (assignedByAdmin(existing)) return assignedError();
    const moved: ScheduleEntry = { ...existing, date, startTime, endTime: cleanTime(body.endTime) || existing.endTime };
    await putJson(entryPath(user.email, id), moved);
    return NextResponse.json({ entry: moved });
  }
  if (String(body.action || "") !== "delete" || !id) {
    return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
  }
  const entries = await listJson<ScheduleEntry>(entryPrefix(user.email));
  const target = entries.find((e) => e.id === id);
  if (!target) {
    return NextResponse.json({ error: "Eintrag nicht gefunden." }, { status: 404 });
  }
  if (assignedByAdmin(target)) return assignedError();
  await deleteJson(entryPath(user.email, id));
  return NextResponse.json({ ok: true });
}

/** Vom Admin geplante Einsätze (Zuweisung, Putzplan, Bedarf) verschiebt
 *  oder löscht nur der Admin — der Mitarbeiter beantragt Tausch oder
 *  Abwesenheit (Sicherheits-Prüfung, 13.12.2026). */
function assignedByAdmin(e: ScheduleEntry): boolean {
  const x = e as ScheduleEntry & { assignedBy?: string; planId?: string; demandId?: string };
  return Boolean(x.assignedBy || x.planId || x.demandId);
}
function assignedError() {
  return NextResponse.json(
    { error: "Diesen Einsatz hat dein Admin geplant. Bitte Tausch oder Abwesenheit beantragen." },
    { status: 403 },
  );
}
