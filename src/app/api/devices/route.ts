import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { devicePath, listDevices } from "@/lib/devices";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, putJson } from "@/lib/store";
import { deviceDueState, type Device } from "@/lib/types";

/**
 * Geräte (Bündel 10): Der Admin pflegt Name, Art, Objekt und
 * Wartungs-Termin; Kräfte sehen die Geräte ihrer Objekte (Objekte,
 * an denen sie per Putzplan/Aufgabe eingesetzt sind — Geräte ohne
 * Objekt sieht das ganze Team). Jede Antwort trägt den
 * Wartungs-Zustand (ok/bald/faellig) gleich mit.
 */

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

function cleanDate(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function context() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 }) };
  const company = await companyOfUser(me);
  return { session, me, company };
}

function withDue(device: Device) {
  return { ...device, due: deviceDueState(device, localToday()) };
}

/** Geräte der Firma; Kräfte nur ihre Objekte (+ unzugeordnete). */
export async function GET() {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ company: null, devices: [] });
  const all = await listDevices(company.id);
  let devices = all;
  if (me.role !== "lead") {
    // „Ihre Objekte": Einsatzorte, an denen die Kraft per Putzplan
    // eingesetzt ist — plus Geräte ohne Objekt-Zuordnung.
    const { listPlans } = await import("@/lib/plans");
    const plans = await listPlans(company.id).catch(() => []);
    const mySites = new Set(
      plans
        .filter((p) => p.assigneeEmail?.toLowerCase() === me.email.toLowerCase())
        .map((p) => p.siteId),
    );
    devices = all.filter((d) => !d.siteId || mySites.has(d.siteId));
  }
  return NextResponse.json({
    company: { id: company.id, name: company.name, sites: company.sites || [] },
    me: { email: me.email, name: me.name, role: me.role },
    devices: devices.map(withDue),
  });
}

function cleanDeviceFields(body: Record<string, unknown>, company: { sites?: { id: string; name: string }[] }) {
  const name = cleanText(body.name, 80);
  const kind = cleanText(body.kind, 60);
  if (!name || !kind) return null;
  const siteId = cleanText(body.siteId, 80);
  const site = siteId ? (company.sites || []).find((s) => s.id === siteId) : undefined;
  return {
    name,
    kind,
    siteId: site?.id,
    siteName: site?.name,
    maintenanceDate: cleanDate(body.maintenanceDate),
    note: cleanText(body.note, 200),
  };
}

/** Gerät anlegen (nur Admin). */
export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Keine Firma gefunden." }, { status: 400 });
  if (me.role !== "lead") return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const fields = cleanDeviceFields(body, company);
  if (!fields) {
    return NextResponse.json({ error: "Name und Art werden gebraucht." }, { status: 400 });
  }
  const now = new Date().toISOString();
  const device: Device = {
    id: randomUUID(),
    companyId: company.id,
    ...fields,
    createdBy: me.email,
    createdAt: now,
    updatedAt: now,
  };
  await putJson(devicePath(company.id, device.id), device);
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: me.email,
    action: "device.create",
    summary: `Gerät angelegt: ${device.name} (${device.kind})${device.siteName ? ` · ${device.siteName}` : ""}`,
  });
  return NextResponse.json({ device: withDue(device) }, { status: 201 });
}

/** Gerät ändern oder löschen (nur Admin). */
export async function PATCH(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Keine Firma gefunden." }, { status: 400 });
  if (me.role !== "lead") return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  if (!id) return NextResponse.json({ error: "Gerät fehlt." }, { status: 400 });
  const existing = await getJson<Device>(devicePath(company.id, id));
  if (!existing) return NextResponse.json({ error: "Gerät nicht gefunden." }, { status: 404 });
  const action = String(body.action || "");

  if (action === "delete") {
    await deleteJson(devicePath(company.id, id));
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: me.email,
      action: "device.delete",
      summary: `Gerät entfernt: ${existing.name}`,
    });
    return NextResponse.json({ ok: true });
  }
  if (action === "update") {
    const fields = cleanDeviceFields(body, company);
    if (!fields) {
      return NextResponse.json({ error: "Name und Art werden gebraucht." }, { status: 400 });
    }
    const updated: Device = {
      ...existing,
      ...fields,
      // Wartungs-Stand geändert → der Job darf wieder hinweisen.
      lastDueNotifiedAt:
        fields.maintenanceDate !== existing.maintenanceDate ? undefined : existing.lastDueNotifiedAt,
      updatedAt: new Date().toISOString(),
    };
    await putJson(devicePath(company.id, id), updated);
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: me.email,
      action: "device.update",
      summary: `Gerät geändert: ${updated.name}${updated.maintenanceDate ? ` · Wartung ${updated.maintenanceDate}` : ""}`,
    });
    return NextResponse.json({ device: withDue(updated) });
  }
  return NextResponse.json({ error: "Unbekannte Aktion." }, { status: 400 });
}
