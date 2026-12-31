import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { isClientOf, ownSites } from "@/lib/client-gate";
import { companyOfUser } from "@/lib/company";
import { fileMeta, isId } from "@/lib/chat-files";

/** Marke der Defekt-Videos (gleich wie in ./video/route.ts). */
const DEVICE_MARK = "device";
import { guideFor } from "@/lib/device-guides";
import { DEVICE_KINDS, devicePath, listDevices } from "@/lib/devices";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, putJson, updateJson } from "@/lib/store";
import { notifyUser } from "@/lib/notify";
import { storePhoto } from "@/lib/photos";
import { entriesAt } from "@/lib/workdata";
import { deviceDueState, type Company, type Device, type DeviceDefect, type DeviceLoan } from "@/lib/types";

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

const cleanList = (v: unknown, n: number) => (Array.isArray(v) ? v.map((x) => cleanText(x, 240)).filter((x): x is string => Boolean(x)).slice(0, n) : undefined);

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
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { error: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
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
  let all = await listDevices(company.id);
  if (company.demo && !all.length) {
    await seedDemoDevices(company, me.email);
    all = await listDevices(company.id);
  }
  let devices = all;
  if (isClientOf(me, company)) {
    // Auftraggeber: nur Geräte an den eigenen Objekten, nicht der Bestand der Firma.
    const own = new Set(ownSites(me, company.sites).map((s) => s.id));
    devices = all.filter((d) => d.siteId && own.has(d.siteId));
  } else if (me.role !== "lead") {
    // „Ihre Objekte": Einsatzorte, an denen die Kraft per Putzplan
    // eingesetzt ist — plus Geräte ohne Objekt-Zuordnung.
    const { listPlans } = await import("@/lib/plans");
    const plans = await listPlans(company.id).catch(() => []);
    const mySites = new Set(
      plans
        .filter((p) => p.assigneeEmail?.toLowerCase() === me.email.toLowerCase())
        .map((p) => p.siteId),
    );
    // Dazu jedes Objekt, an dem sie im Dienstplan steht.
    const names = new Set((await entriesAt(company.id, me.email).catch(() => [])).map((e) => (e.label || "").toLowerCase()));
    devices = all.filter((d) => !d.siteId || mySites.has(d.siteId) || names.has((d.siteName || "").toLowerCase()) || (d.loan && (d.loan.byEmail === me.email || names.has(d.loan.siteName.toLowerCase()))));
  }
  return NextResponse.json({
    company: { id: company.id, name: company.name, sites: me.role === "lead" ? company.sites || [] : (isClientOf(me, company) ? ownSites(me, company.sites) : company.sites || []).map(({ clientEmail: _c, ...rest }) => rest) },
    me: { email: me.email, name: me.name, role: me.role },
    devices: devices.map(withDue),
    kinds: DEVICE_KINDS,
    // Fertige Anleitungen für die Apps (lib/device-guides).
    guides: DEVICE_KINDS.map((k) => ({ ...guideFor(k), kind: k })).filter((g) => g.steps),
  });
}

/** Beispiel-Firma: ein paar Geräte, eins ausgeliehen, eins defekt. */
async function seedDemoDevices(company: Company, by: string) {
  const [a, b] = company.sites || [];
  if (!a || !b) return;
  const at = new Date().toISOString();
  const plus = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const base = { companyId: company.id, createdBy: by, createdAt: at, updatedAt: at };
  const list: Omit<Device, keyof typeof base>[] = [
    { id: "demo-sauger", name: "Trockensauger", kind: "Staubsauger", siteId: a.id, siteName: a.name, count: 2, note: "Abstellraum links" },
    { id: "demo-bohner", name: "Bohnermaschine", kind: "Bohnermaschine", siteId: a.id, siteName: a.name, loan: { id: "demo-l", siteId: b.id, siteName: b.name, from: plus(-1), until: plus(3), back: "fahrer", note: "Steht im Putzraum im Keller.", byEmail: by, byName: "Marco Beispiel", at } },
    { id: "demo-scheuer", name: "Große Bodenmaschine", kind: "Scheuersaugmaschine", siteId: b.id, siteName: b.name, maintenanceDate: plus(9), defects: [{ id: "demo-d", text: "Saugt das Wasser nicht mehr richtig auf", byEmail: by, byName: "Kerstin Beispiel", at }] },
    { id: "demo-leiter", name: "Stehleiter, 6 Stufen", kind: "Leiter", siteId: b.id, siteName: b.name },
  ];
  for (const d of list) await putJson(devicePath(company.id, d.id), { ...base, ...d });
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
    count: Math.min(500, Math.max(1, Math.round(Number(body.count) || 1))),
    brand: cleanText(body.brand, 60),
    model: cleanText(body.model, 60),
    steps: cleanList(body.steps, 12),
    care: cleanList(body.care, 8),
    safety: cleanText(body.safety, 240),
    manualUrl: typeof body.manualUrl === "string" && /^https:\/\/\S+$/.test(body.manualUrl.trim()) ? body.manualUrl.trim().slice(0, 400) : undefined,
  };
}

/** Defekt zu einem Gerät melden (Text, Foto und/oder Video); die Leitung erfährt es sofort. */
async function reportDefect(company: Company, me: Awaited<ReturnType<typeof findUser>> & object, existing: Device, body: Record<string, unknown>) {
  const id = existing.id;
  if (me.memberRole === "client") return NextResponse.json({ error: "Das meldet das Team." }, { status: 403 });
  const text = cleanText(body.text, 600);
  const photoUrl = body.photo ? await storePhoto(`tmax/device-photos/${company.id}`, body.photo) : undefined;
  // Video: nur ein eigenes, als Defekt-Video hochgeladenes.
  const vm = typeof body.videoId === "string" && isId(body.videoId) ? await fileMeta(company.id, body.videoId) : null;
  const video = vm && vm.owner === me.email.toLowerCase() && vm.toEmail === DEVICE_MARK && vm.type.startsWith("video/") ? { id: vm.id, name: vm.name, type: vm.type, size: vm.size } : undefined;
  if (body.videoId && !video) return NextResponse.json({ error: "Das Video ist nicht angekommen. Bitte noch einmal aufnehmen." }, { status: 400 });
  if (!text && !photoUrl && !video) return NextResponse.json({ error: "Sag kurz, was kaputt ist, oder filme oder fotografiere es." }, { status: 400 });
  const defect: DeviceDefect = { id: randomUUID(), text: text || (video ? "Siehe Video" : "Siehe Foto"), ...(photoUrl ? { photoUrl } : {}), ...(video ? { video } : {}), byEmail: me.email, byName: me.name, at: new Date().toISOString() };
  const saved = await updateJson<Device>(devicePath(company.id, id), (d) => (d ? { ...d, defects: [defect, ...(d.defects || [])].slice(0, 30), updatedAt: defect.at } : undefined));
  if (company.ownerEmail.toLowerCase() !== me.email.toLowerCase())
    await notifyUser({ userEmail: company.ownerEmail, companyId: company.id, kind: "note.damage", title: `${existing.name} ist defekt${video ? " (mit Video)" : ""}`, body: `${me.name.split(" ")[0]}: ${defect.text}${existing.siteName ? ` (${existing.siteName})` : ""}` });
  return NextResponse.json({ device: withDue(saved || existing), defectId: defect.id }, { status: 201 });
}

/** Gerät anlegen (nur Admin). Ausnahme: `defectNew` – das Team meldet ein Gerät, das noch nicht in der Liste steht. */
export async function POST(req: Request) {
  const ctx = await context();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  if (body.action === "defectNew") {
    if (me.memberRole === "client") return NextResponse.json({ error: "Das meldet das Team." }, { status: 403 });
    const name = cleanText(body.name, 80);
    if (!name) return NextResponse.json({ error: "Sag kurz, welches Gerät das ist." }, { status: 400 });
    const site = cleanText(body.siteName, 120);
    const at = new Date().toISOString();
    const fresh: Device = { id: randomUUID(), companyId: company.id, name, kind: "Sonstiges", ...(site ? { siteName: site } : {}), note: `Von ${me.name.split(" ")[0]} gemeldet`, createdBy: me.email, createdAt: at, updatedAt: at };
    const vm = typeof body.videoId === "string" && isId(body.videoId) ? await fileMeta(company.id, body.videoId) : null;
    if (body.videoId && !vm) return NextResponse.json({ error: "Das Video ist nicht angekommen. Bitte noch einmal aufnehmen." }, { status: 400 });
    await putJson(devicePath(company.id, fresh.id), fresh);
    const res = await reportDefect(company, me, fresh, body);
    if (!res.ok) await deleteJson(devicePath(company.id, fresh.id)).catch(() => undefined);
    return res;
  }
  if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const fields = cleanDeviceFields(body, company);
  if (!fields) {
    return NextResponse.json({ error: "Name und Art werden gebraucht." }, { status: 400 });
  }
  const now = new Date().toISOString();
  const id = randomUUID();
  const photoUrl = body.photo ? await storePhoto(`tmax/device-photos/${company.id}`, body.photo) : undefined;
  const device: Device = {
    id,
    companyId: company.id,
    ...fields,
    ...(photoUrl ? { photoUrl } : {}),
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
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  if (!id) return NextResponse.json({ error: "Gerät fehlt." }, { status: 400 });
  const existing = await getJson<Device>(devicePath(company.id, id));
  if (!existing) return NextResponse.json({ error: "Gerät nicht gefunden." }, { status: 404 });
  const action = String(body.action || "");

  // Defekt melden darf jede Person im Team, die Leitung erfährt es sofort.
  if (action === "defect") {
    return reportDefect(company, me, existing, body);
  }
  // Ausleihen und zurückgeben: wer das Gerät mitnimmt, trägt es ein.
  if (action === "loan" || action === "loanReturn") {
    if (me.memberRole === "client") return NextResponse.json({ error: "Das macht das Team." }, { status: 403 });
    // Zweimal getippt: schon zurück, dann auch keine zweite Nachricht.
    if (action === "loanReturn" && !existing.loan) return NextResponse.json({ device: withDue(existing) });
    const now = new Date().toISOString();
    let loan: DeviceLoan | undefined;
    if (action === "loan") {
      const site = (company.sites || []).find((s) => s.id === body.siteId);
      const siteName = site?.name || cleanText(body.siteName, 120);
      const until = cleanDate(body.until);
      if (!siteName || !until || until < localToday()) return NextResponse.json({ error: "Wohin geht es und bis wann?" }, { status: 400 });
      loan = { id: randomUUID(), ...(site ? { siteId: site.id } : {}), siteName, from: cleanDate(body.from) || localToday(), until, back: body.back === "bringen" || body.back === "fahrer" ? body.back : "abholen", note: cleanText(body.note, 240), byEmail: me.email, byName: me.name, at: now };
    }
    const saved = await updateJson<Device>(devicePath(company.id, id), (d) => {
      if (!d) return undefined;
      const past = d.loan ? [{ ...d.loan, returnedAt: d.loan.returnedAt || now }, ...(d.loans || [])].slice(0, 20) : d.loans;
      const { loan: _old, ...rest } = d;
      void _old;
      return { ...rest, ...(loan ? { loan } : {}), ...(past ? { loans: past } : {}), updatedAt: now };
    });
    if (company.ownerEmail.toLowerCase() !== me.email.toLowerCase())
      await notifyUser({ userEmail: company.ownerEmail, companyId: company.id, kind: "device.due", title: loan ? `${existing.name} ist unterwegs` : `${existing.name} ist zurück`, body: loan ? `${me.name.split(" ")[0]} hat es bis ${loan.until.slice(8)}.${loan.until.slice(5, 7)}. in ${loan.siteName}.` : `${me.name.split(" ")[0]} hat es zurückgebracht.` });
    return NextResponse.json({ device: withDue(saved || existing) });
  }
  if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  if (action === "defectDone") {
    const at = new Date().toISOString();
    let who: DeviceDefect | undefined;
    const saved = await updateJson<Device>(devicePath(company.id, id), (d) => (d ? { ...d, defects: (d.defects || []).map((x) => (x.id === body.defectId ? (who = { ...x, doneAt: at, doneByName: me.name }) : x)), updatedAt: at } : undefined));
    if (who && who.byEmail.toLowerCase() !== me.email.toLowerCase())
      await notifyUser({ userEmail: who.byEmail, companyId: company.id, kind: "note.damage", title: `${existing.name} geht wieder`, body: "Danke fürs Melden." });
    return NextResponse.json({ device: withDue(saved || existing) });
  }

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
      // Ältere Oberflächen schicken die neuen Felder nicht mit: dann bleibt der Stand.
      ...Object.fromEntries((["count", "brand", "model", "steps", "care", "safety", "manualUrl"] as const).filter((k) => !(k in body)).map((k) => [k, existing[k]])),
      ...(body.photo ? { photoUrl: (await storePhoto(`tmax/device-photos/${company.id}`, body.photo)) || existing.photoUrl } : {}),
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
  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
