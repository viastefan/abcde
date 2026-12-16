import { randomUUID } from "crypto";
import { awardSafe } from "@/lib/game";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { listMaterialOrders, materialPath } from "@/lib/materials";
import { notifyUser } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, putJson } from "@/lib/store";
import {
  MATERIAL_CATEGORIES,
  MATERIAL_STATUS_LABELS,
  type MaterialCategory,
  type MaterialItem,
  type MaterialOrder,
  type MaterialStatus,
} from "@/lib/types";

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

function cleanItems(value: unknown): MaterialItem[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items: MaterialItem[] = [];
  for (const raw of value.slice(0, 30)) {
    if (!raw || typeof raw !== "object") continue;
    const label = cleanText((raw as { label?: unknown }).label, 120);
    if (!label) continue;
    items.push({ label, qty: cleanText((raw as { qty?: unknown }).qty, 40) || "" });
  }
  return items.length ? items : undefined;
}

async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 }) };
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
  const body = await req.json().catch(() => ({}));
  const items = cleanItems(body.items);
  if (!items) {
    return NextResponse.json({ error: "Mindestens eine Position (Artikel) wird gebraucht." }, { status: 400 });
  }
  const category: MaterialCategory = (MATERIAL_CATEGORIES as string[]).includes(body.category)
    ? (body.category as MaterialCategory)
    : "material";
  // Das Objekt gilt nur, wenn es in der Firma existiert; sonst bleibt die Meldung ohne Zuordnung.
  const wantedSite = cleanText(body.siteName, 120);
  const siteName = wantedSite
    ? (company.sites || []).find((s) => s.name.trim().toLowerCase() === wantedSite.toLowerCase())?.name
    : undefined;
  const urgent = body.urgent === true;
  const order: MaterialOrder = {
    id: randomUUID(),
    companyId: company.id,
    userEmail: me.email.toLowerCase(),
    userName: me.name,
    category,
    items,
    note: cleanText(body.note, 300),
    ...(siteName ? { siteName } : {}),
    ...(urgent ? { urgent: true } : {}),
    status: "offen",
    createdAt: new Date().toISOString(),
  };
  await putJson(materialPath(company.id, order.id), order);
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "material.create",
    summary: `Materialbestellung${siteName ? ` für ${siteName}` : ""} eingereicht${urgent ? " (dringend)" : ""}: ${items.map((i) => `${i.label}${i.qty ? ` × ${i.qty}` : ""}`).join(", ")}`,
  });
  if (company.ownerEmail !== me.email.toLowerCase()) {
    await notifyUser({
      userEmail: company.ownerEmail,
      companyId: company.id,
      kind: "material.request",
      title: `${urgent ? "Dringend: " : ""}Material${siteName ? ` für ${siteName}` : ""} von ${me.name}`,
      body: `${items.map((i) => `${i.label}${i.qty ? ` × ${i.qty}` : ""}`).join(", ")}${order.note ? ` · „${order.note}"` : ""} — Status steht auf „Offen".`,
    });
  }
  return NextResponse.json({ order }, { status: 201 });
}

/** Status setzen (Admin) oder eigene offene Bestellung zurückziehen (löschen). */
export async function PATCH(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Keine Firma gefunden." }, { status: 400 });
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
    if (me.role !== "lead") return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });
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

  return NextResponse.json({ error: "Unbekannte Aktion." }, { status: 400 });
}
