import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { availabilityPath, getAvailability } from "@/lib/planning";
import { currentUser } from "@/lib/session";
import { putJson } from "@/lib/store";
import type { Availability } from "@/lib/types";

function cleanTime(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : undefined;
}

/** Eigene Verfügbarkeit lesen; Admins dürfen die eines Mitglieds lesen (?email=). */
export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 });
  const emailParam = new URL(req.url).searchParams.get("email")?.trim().toLowerCase();
  let target = me.email;
  if (emailParam && emailParam !== me.email.toLowerCase()) {
    if (me.role !== "lead") return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });
    const company = await companyOfUser(me);
    const members = company ? await companyMembers(company.id) : [];
    if (!members.some((m) => m.email.toLowerCase() === emailParam)) {
      return NextResponse.json({ error: "Die Person gehört nicht zu deiner Firma." }, { status: 403 });
    }
    target = emailParam;
  }
  const availability = await getAvailability(target);
  return NextResponse.json({ availability: availability || { userEmail: target, weekly: {}, updatedAt: null } });
}

/** Eigene Wochen-Verfügbarkeit speichern. */
export async function PUT(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const raw = body.weekly && typeof body.weekly === "object" ? (body.weekly as Record<string, unknown>) : {};
  const weekly: Availability["weekly"] = {};
  for (const [key, value] of Object.entries(raw)) {
    const day = Number(key);
    if (!Number.isInteger(day) || day < 0 || day > 6) continue;
    if (value === "off") {
      weekly[day] = "off";
      continue;
    }
    if (value && typeof value === "object") {
      const from = cleanTime((value as { from?: unknown }).from);
      const to = cleanTime((value as { to?: unknown }).to);
      if (from && to && from < to) weekly[day] = { from, to };
    }
  }
  const availability: Availability = {
    userEmail: me.email.toLowerCase(),
    weekly,
    updatedAt: new Date().toISOString(),
  };
  await putJson(availabilityPath(me.email), availability);
  return NextResponse.json({ availability });
}
