import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { readIncident } from "@/lib/incident-read";
import { currentUser } from "@/lib/session";

/** Unfall erzählen, Nello füllt die Felder (lib/incident-read). Gespeichert wird hier nichts, gemeldet erst mit der Taste. */
export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 3000) : "";
  if (text.length < 5) return NextResponse.json({ error: "Erzähl kurz, was passiert ist." }, { status: 400 });
  const company = await companyOfUser(me);
  return NextResponse.json(readIncident(text, (company?.sites || []).map((s) => s.name)));
}
