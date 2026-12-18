import { logged, txt, von } from "@/lib/logged";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { deleteJson, listJson, putJson } from "@/lib/store";
import { CONTRACT_SERVICES, CONTRACT_STATUS, type Contract, type ContractService, type ContractStatus } from "@/lib/types";

const contractPath = (email: string, id: string) =>
  `tmax/contracts/${encodeURIComponent(email.toLowerCase())}/${id}.json`;
const contractPrefix = (email: string) => `tmax/contracts/${encodeURIComponent(email.toLowerCase())}/`;

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

function cleanDate(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

function cleanRate(value: unknown): number | undefined {
  const n = typeof value === "string" ? Number(value.replace(",", ".")) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n <= 0 || n > 10000) return undefined;
  return Math.round(n * 100) / 100;
}

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const contracts = await listJson<Contract>(contractPrefix(user.email));
  contracts.sort((a, b) => a.client.localeCompare(b.client));
  return NextResponse.json({ contracts });
}

function cleanNum(value: unknown, max: number): number | undefined {
  const n = typeof value === "string" ? Number(value.replace(",", ".")) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > max) return undefined;
  return Math.round(n * 100) / 100;
}

/** Die erweiterten Felder (Ausbau 13.12.2026), alle geprüft und optional. */
function extraFields(body: Record<string, unknown>): Partial<Contract> {
  const service = typeof body.service === "string" && body.service in CONTRACT_SERVICES ? (body.service as ContractService) : undefined;
  const status = typeof body.status === "string" && body.status in CONTRACT_STATUS ? (body.status as ContractStatus) : undefined;
  const billing = body.billing === "pauschal" ? "pauschal" : body.billing === "stunden" ? "stunden" : undefined;
  const email = cleanText(body.contactEmail, 160);
  return {
    site: cleanText(body.site, 120),
    service,
    billing,
    monthlyFee: cleanNum(body.monthlyFee, 1_000_000),
    hoursPerMonth: cleanNum(body.hoursPerMonth, 2000),
    rhythm: cleanText(body.rhythm, 80),
    noticeMonths: cleanNum(body.noticeMonths, 36),
    contactName: cleanText(body.contactName, 120),
    contactEmail: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : undefined,
    status,
  };
}

/** Vertrag anlegen. */
async function runPost(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const client = cleanText(body.client, 120);
  const extra = extraFields(body);
  const pauschal = extra.billing === "pauschal";
  const hourlyRate = cleanRate(body.hourlyRate) ?? (pauschal ? 0 : undefined);
  if (!client || hourlyRate === undefined || (pauschal && !extra.monthlyFee)) {
    return NextResponse.json(
      { error: pauschal ? "Kunde und Monatspauschale werden gebraucht." : "Kunde und Stundensatz werden gebraucht." },
      { status: 400 },
    );
  }
  const contract: Contract = {
    id: randomUUID(),
    userEmail: user.email,
    client,
    hourlyRate,
    startDate: cleanDate(body.startDate),
    endDate: cleanDate(body.endDate),
    note: cleanText(body.note, 500),
    createdAt: new Date().toISOString(),
    ...extra,
    status: extra.status || "aktiv",
  };
  await putJson(contractPath(user.email, contract.id), contract);
  return NextResponse.json({ contract }, { status: 201 });
}

/** Ändern, kündigen, wieder aktivieren oder löschen — nur eigene Verträge. */
async function runPatch(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const action = String(body.action || "");
  const contracts = await listJson<Contract>(contractPrefix(user.email));
  const cur = contracts.find((c) => c.id === id);
  if (!id || !cur) return NextResponse.json({ error: "Vertrag nicht gefunden." }, { status: 404 });
  if (action === "delete") {
    await deleteJson(contractPath(user.email, id));
    return NextResponse.json({ ok: true });
  }
  let next: Contract;
  const now = new Date().toISOString();
  if (action === "cancel") {
    const end = cleanDate(body.endDate);
    if (!end) return NextResponse.json({ error: "Ein Enddatum wird gebraucht." }, { status: 400 });
    next = { ...cur, status: "gekuendigt", cancelledAt: now.slice(0, 10), endDate: end, updatedAt: now };
  } else if (action === "activate") {
    next = { ...cur, status: "aktiv", cancelledAt: undefined, updatedAt: now };
  } else if (action === "update") {
    const extra = extraFields(body);
    const client = cleanText(body.client, 120) || cur.client;
    const rate = body.hourlyRate === undefined ? cur.hourlyRate : cleanRate(body.hourlyRate) ?? (extra.billing === "pauschal" ? 0 : cur.hourlyRate);
    next = {
      ...cur,
      ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== undefined)),
      client,
      hourlyRate: rate,
      startDate: body.startDate === "" ? undefined : cleanDate(body.startDate) ?? cur.startDate,
      endDate: body.endDate === "" ? undefined : cleanDate(body.endDate) ?? cur.endDate,
      note: body.note === "" ? undefined : cleanText(body.note, 500) ?? cur.note,
      updatedAt: now,
    };
    if (next.billing === "pauschal" && !next.monthlyFee) {
      return NextResponse.json({ error: "Die Monatspauschale fehlt." }, { status: 400 });
    }
  } else {
    return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
  }
  await putJson(contractPath(user.email, id), next);
  return NextResponse.json({ contract: next });
}

export const POST = logged("vertrag", runPost, (b) => `Vertrag angelegt${von(b.customer, b.title, b.site)}`);

export const PATCH = logged("vertrag", runPatch, (b) => `Vertrag ${{ delete: "gelöscht", cancel: "gekündigt", activate: "aktiviert" }[txt(b.action)] || "geändert"}${von(b.customer, b.title, b.site)}`);
