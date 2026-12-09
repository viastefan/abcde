import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { deleteJson, listJson, putJson } from "@/lib/store";
import type { Contract } from "@/lib/types";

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
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const contracts = await listJson<Contract>(contractPrefix(user.email));
  contracts.sort((a, b) => a.client.localeCompare(b.client));
  return NextResponse.json({ contracts });
}

/** Vertrag anlegen. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const client = cleanText(body.client, 120);
  const hourlyRate = cleanRate(body.hourlyRate);
  if (!client || hourlyRate === undefined) {
    return NextResponse.json({ error: "Kunde und Stundensatz werden gebraucht." }, { status: 400 });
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
  };
  await putJson(contractPath(user.email, contract.id), contract);
  return NextResponse.json({ contract }, { status: 201 });
}

/** delete */
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  if (String(body.action || "") !== "delete" || !id) {
    return NextResponse.json({ error: "Unbekannte Aktion." }, { status: 400 });
  }
  const contracts = await listJson<Contract>(contractPrefix(user.email));
  if (!contracts.some((c) => c.id === id)) {
    return NextResponse.json({ error: "Vertrag nicht gefunden." }, { status: 404 });
  }
  await deleteJson(contractPath(user.email, id));
  return NextResponse.json({ ok: true });
}
