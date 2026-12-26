import { clientStop } from "@/lib/client-gate";
import { awardSafe } from "@/lib/game";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { listMaterialOrders, materialPath } from "@/lib/materials";
import { notifyUser } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import { submitMaterial } from "@/lib/submit/material";
import { deleteJson, getJson, putJson } from "@/lib/store";
import {
  MATERIAL_CATEGORIES,
  MATERIAL_STATUS_LABELS,
  type MaterialOrder,
  type MaterialStatus,
} from "@/lib/types";

async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  const company = await companyOfUser(me);
  return { session, me, company };
}

/** Eigene Bestellungen; Admins sehen alle der Firma. Filter: ?category= (Bündel 10). */
export async function GET(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ company: null, orders: [] });
  const all = await listMaterialOrders(company.id);
  let orders =
    me.role === "lead" ? all : all.filter((o) => o.userEmail.toLowerCase() === me.email.toLowerCase());
  const category = new URL(req.url).searchParams.get("category");
  if (category && (MATERIAL_CATEGORIES as string[]).includes(category)) {
    orders = orders.filter((o) => (o.category || "material") === category);
  }
  return NextResponse.json({
    company: { id: company.id, name: company.name },
    me: { email: me.email, name: me.name, role: me.role },
    orders,
  });
}

/** Bestellung einreichen (Artikel + Menge als Freitext-Positionen). */
export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) {
    return NextResponse.json(
      { error: "Materialbestellungen laufen über deine Firma — tritt zuerst einer bei oder lege eine an." },
      { status: 400 },
    );
  }
  // Auftraggeber gehören nicht zum Team (lib/client-gate).
  const stop = clientStop(me, company);
  if (stop) return stop;
  const body = await req.json().catch(() => ({}));
  const out = await submitMaterial(me, company, body);
  return NextResponse.json(out.data, { status: out.status });
}

/** Status setzen (Admin) oder eigene offene Bestellung zurückziehen (löschen). */
export async function PATCH(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  if (!id) return NextResponse.json({ error: "Bestellung fehlt." }, { status: 400 });
  const order = await getJson<MaterialOrder>(materialPath(company.id, id));
  if (!order) return NextResponse.json({ error: "Bestellung nicht gefunden." }, { status: 404 });
  const action = String(body.action || "");

  if (action === "cancel") {
    if (order.userEmail.toLowerCase() !== me.email.toLowerCase()) {
      return NextResponse.json({ error: "Das ist nicht deine Bestellung." }, { status: 403 });
    }
    if (order.status !== "offen") {
      return NextResponse.json({ error: "Nur offene Bestellungen lassen sich zurückziehen." }, { status: 400 });
    }
    await deleteJson(materialPath(company.id, id));
    return NextResponse.json({ ok: true });
  }

  if (action === "status") {
    if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    const status = (["offen", "bestellt", "erledigt"] as MaterialStatus[]).includes(body.status)
      ? (body.status as MaterialStatus)
      : undefined;
    if (!status) return NextResponse.json({ error: "Status fehlt." }, { status: 400 });
    const updated: MaterialOrder = { ...order, status, statusBy: me.email, statusAt: new Date().toISOString() };
    await putJson(materialPath(company.id, id), updated);
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: order.userEmail,
      action: "material.status",
      summary: `Materialbestellung von ${order.userName} auf „${MATERIAL_STATUS_LABELS[status]}" gesetzt (${order.items.map((i) => i.label).join(", ")})`,
    });
    if (order.userEmail.toLowerCase() !== me.email.toLowerCase() && status !== "offen") {
      // Hilfe fürs Team: der gemeldete Bedarf war echt (vom Admin angenommen) — einmal je Bestellung, höchstens 2 am Tag.
      await awardSafe({
        companyId: company.id,
        userEmail: order.userEmail,
        kind: "material",
        coins: 0,
        reason: `Materialbedarf gemeldet: ${order.items.map((i) => i.label).join(", ").slice(0, 80)}`,
        refId: order.id,
        dailyCap: 2,
      });
    }
    if (order.userEmail.toLowerCase() !== me.email.toLowerCase()) {
      await notifyUser({
        userEmail: order.userEmail,
        companyId: company.id,
        kind: "material.status",
        title: `Materialbestellung: ${MATERIAL_STATUS_LABELS[status]}`,
        body: `Deine Bestellung (${order.items.map((i) => i.label).join(", ")}) steht jetzt auf „${MATERIAL_STATUS_LABELS[status]}".`,
      });
    }
    return NextResponse.json({ order: updated });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
