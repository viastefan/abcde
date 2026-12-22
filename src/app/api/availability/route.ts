import { NextResponse } from "next/server";
import { clientStop } from "@/lib/client-gate";
import { findUser } from "@/lib/auth";
import {
  addException,
  getAvailabilityV2,
  listExceptions,
  removeException,
  saveAvailabilityV2,
} from "@/lib/availability2";
import { companyMembers, companyOfUser } from "@/lib/company";
import { currentUser } from "@/lib/session";
import type { AvailabilityV2, AvailabilityWindow } from "@/lib/types";

function cleanTime(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : undefined;
}
function cleanWindows(value: unknown): AvailabilityWindow[] | "off" | undefined {
  if (value === "off") return "off";
  if (!Array.isArray(value)) return undefined;
  const out: AvailabilityWindow[] = [];
  for (const w of value.slice(0, 4)) {
    const from = cleanTime((w as AvailabilityWindow)?.from);
    const to = cleanTime((w as AvailabilityWindow)?.to);
    if (from && to && from < to) out.push({ from, to });
  }
  return out;
}

async function targetEmail(req: Request, meEmail: string, role: string) {
  const emailParam = new URL(req.url).searchParams.get("email")?.trim().toLowerCase();
  if (!emailParam || emailParam === meEmail.toLowerCase()) return { email: meEmail, company: await companyOfUser((await findUser(meEmail))!) };
  if (role !== "lead") return { error: "Das darf nur die Leitung.", status: 403 as const };
  const me = await findUser(meEmail);
  const company = me ? await companyOfUser(me) : null;
  const members = company ? await companyMembers(company.id) : [];
  if (!company || !members.some((m) => m.email.toLowerCase() === emailParam)) {
    return { error: "Die Person gehört nicht zu deiner Firma.", status: 403 as const };
  }
  return { email: emailParam, company };
}

/**
 * Verfügbarkeit v2 (Integrationsplan Phase 1): Wochenraster mit
 * Mehrfenstern + Datums-Ausnahmen, firmen-scoped. Admins dürfen die
 * eines Mitglieds lesen (?email=). Ohne Firma: leere Antwort.
 */
export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const target = await targetEmail(req, me.email, me.role);
  if ("error" in target) return NextResponse.json({ error: target.error }, { status: target.status });
  if (!target.company) {
    return NextResponse.json({ availability: null, exceptions: [] });
  }
  const availability = await getAvailabilityV2(target.company.id, target.email);
  const exceptions = await listExceptions(target.company.id, target.email);
  return NextResponse.json({
    availability:
      availability || ({ companyId: target.company.id, userEmail: target.email, weekly: {}, undesiredWeekdays: [], updatedAt: "" } satisfies AvailabilityV2),
    exceptions,
  });
}

/** Eigene Wochen-Verfügbarkeit speichern (Mehrfenster + Wünsche). */
export async function PUT(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  // Auftraggeber gehören nicht zum Team (lib/client-gate).
  const stop = clientStop(me, company);
  if (stop) return stop;
  const body = await req.json().catch(() => ({}));
  const raw = body.weekly && typeof body.weekly === "object" ? (body.weekly as Record<string, unknown>) : {};
  const weekly: AvailabilityV2["weekly"] = {};
  for (const [key, value] of Object.entries(raw)) {
    const day = Number(key);
    if (!Number.isInteger(day) || day < 0 || day > 6) continue;
    const cleaned = cleanWindows(value) ?? (value && typeof value === "object" && "from" in value ? cleanWindows([value]) : undefined);
    if (cleaned !== undefined) weekly[day] = cleaned;
  }
  // Fehlt das Feld (z. B. KI-Composer ändert nur einen Tag), bleiben
  // die bestehenden „lieber nicht"-Wünsche erhalten statt gelöscht.
  const existing = await getAvailabilityV2(company.id, me.email);
  const undesired = Array.isArray(body.undesiredWeekdays)
    ? body.undesiredWeekdays.filter((d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6)
    : existing?.undesiredWeekdays || [];
  // Pensum (Einsätze/Monat): fehlt das Feld, bleibt der Bestandswert.
  const monthlyTarget =
    typeof body.monthlyTarget === "number"
      ? body.monthlyTarget
      : existing?.monthlyTarget;
  const saved = await saveAvailabilityV2(company.id, me.email, weekly, undesired as number[], monthlyTarget);
  return NextResponse.json({ availability: saved });
}

/** Ausnahme anlegen (POST) oder löschen (DELETE ?id=). */
export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const date = String(body.date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "Datum fehlt." }, { status: 400 });
  }
  const kind = body.kind === "window" ? "window" : "off";
  const windows = kind === "window" ? cleanWindows(body.windows) : undefined;
  if (kind === "window" && (!Array.isArray(windows) || windows.length === 0)) {
    return NextResponse.json({ error: "Bitte ein Zeitfenster angeben." }, { status: 400 });
  }
  const created = await addException(company.id, me.email, {
    date,
    kind,
    windows: Array.isArray(windows) ? windows : undefined,
    note: typeof body.note === "string" ? body.note : undefined,
  });
  return NextResponse.json({ exception: created });
}

export async function DELETE(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID fehlt." }, { status: 400 });
  const mine = await listExceptions(company.id, me.email);
  if (!mine.some((e) => e.id === id)) {
    return NextResponse.json({ error: "Ausnahme nicht gefunden." }, { status: 404 });
  }
  await removeException(company.id, id);
  return NextResponse.json({ ok: true });
}
