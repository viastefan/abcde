import { logged, von } from "@/lib/logged";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { listDemands, removeDemand, saveDemand } from "@/lib/assignment";
import { companyOfOwner , adminCompanyOf } from "@/lib/company";
import { listPlans } from "@/lib/plans";
import { currentUser } from "@/lib/session";
import type { StaffingDemand } from "@/lib/types";

async function adminCompany() {
  const session = await currentUser();
  if (!session) return { error: "Bitte melde dich neu an.", status: 401 } as const;
  const me = await findUser(session.email);
  if (!me || me.role !== "lead") return { error: "Das darf nur die Leitung.", status: 403 } as const;
  const company = await adminCompanyOf(me);
  if (!company) return { error: "Du bist noch in keiner Firma.", status: 404 } as const;
  return { me, company } as const;
}

/** Bedarf (Integrationsplan Phase 2): Liste, Anlegen, Löschen,
    aus Putzplänen ableiten. */
export async function GET() {
  const ctx = await adminCompany();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  return NextResponse.json({ demands: await listDemands(ctx.company.id) });
}

async function runPost(req: Request) {
  const ctx = await adminCompany();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const body = await req.json().catch(() => ({}));

  if (body.action === "derive") {
    // Aus Putzplänen ableiten: je Plan ein Bedarf (Objekt, Wochentage,
    // Zeit aus dem Plan; Soll-Besetzung = hinterlegte Kräfte, min. 1).
    const plans = await listPlans(ctx.company.id);
    const existing = await listDemands(ctx.company.id);
    let created = 0;
    for (const plan of plans) {
      if (existing.some((d) => d.planId === plan.id)) continue;
      const demand: StaffingDemand = {
        id: randomUUID(),
        companyId: ctx.company.id,
        siteName: plan.siteName || plan.title,
        planId: plan.id,
        weekdays: plan.weekdays?.length ? plan.weekdays : [0, 1, 2, 3, 4],
        validFrom: new Date().toISOString().slice(0, 10),
        startTime: plan.startTime || "08:00",
        endTime: plan.endTime || "12:00",
        headcount: 1,
        active: true,
        createdBy: ctx.me.email,
        createdAt: new Date().toISOString(),
      };
      await saveDemand(demand);
      created++;
    }
    return NextResponse.json({ ok: true, created, demands: await listDemands(ctx.company.id) });
  }

  const siteName = String(body.siteName || "").trim().slice(0, 90);
  const startTime = String(body.startTime || "");
  const endTime = String(body.endTime || "");
  const weekdays = Array.isArray(body.weekdays)
    ? body.weekdays.filter((d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6)
    : [];
  if (!siteName || !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(endTime) || startTime >= endTime || !weekdays.length) {
    return NextResponse.json({ error: "Bitte Objekt, Wochentage und Zeit (von < bis) angeben." }, { status: 400 });
  }
  const demand: StaffingDemand = {
    id: randomUUID(),
    companyId: ctx.company.id,
    siteName,
    qualification: typeof body.qualification === "string" ? body.qualification.slice(0, 60) : undefined,
    weekdays: weekdays as number[],
    validFrom: typeof body.validFrom === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.validFrom) ? body.validFrom : new Date().toISOString().slice(0, 10),
    validTo: typeof body.validTo === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.validTo) ? body.validTo : undefined,
    startTime,
    endTime,
    headcount: Math.min(20, Math.max(1, Number(body.headcount) || 1)),
    active: body.active !== false,
    createdBy: ctx.me.email,
    createdAt: new Date().toISOString(),
  };
  await saveDemand(demand);
  return NextResponse.json({ demand });
}

async function runDelete(req: Request) {
  const ctx = await adminCompany();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID fehlt." }, { status: 400 });
  await removeDemand(ctx.company.id, id);
  return NextResponse.json({ ok: true });
}

export const POST = logged("plan", runPost, (b) => (b.action === "derive" ? "Bedarf aus Putzplänen übernommen" : `Bedarf gespeichert${von(b.siteName)}`));

export const DELETE = logged("plan", runDelete, () => "Bedarf gelöscht");
