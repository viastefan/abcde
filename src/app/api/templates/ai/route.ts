/**
 * Vorlage anpassen: „30 Tage Urlaub", „Stundenlohn 15,50" oder ein freier
 * Zusatz. Seit 30.12.2026 ohne Sprachmodell: Vertrags- und Lohninhalte
 * verlassen den Server nie, es gelten die festen Regeln in
 * lib/contract-additions.ts. Adresse und Antwort (`{ text }`) bleiben wie vorher.
 */
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { addToContract } from "@/lib/contract-additions";
import { currentUser } from "@/lib/session";

export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Lege zuerst eine Firma an oder tritt einer bei." }, { status: 400 });
  if ((me.memberRole || "worker") === "client" && company.ownerEmail !== me.email.toLowerCase()) {
    return NextResponse.json({ error: "Vorlagen anpassen ist dem Team vorbehalten." }, { status: 403 });
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const text = typeof body.text === "string" ? body.text.slice(0, 30_000) : "";
  const instruction = typeof body.instruction === "string" ? body.instruction.trim().slice(0, 1_000) : "";
  const fresh = body.fresh === true;
  if (!text.trim() && !fresh) return NextResponse.json({ error: "Der Text ist leer." }, { status: 400 });
  if (!instruction) return NextResponse.json({ error: "Schreib kurz, was sich ändern soll." }, { status: 400 });
  const out = addToContract(fresh ? "" : text, instruction);
  if (!fresh && out === text) return NextResponse.json({ error: "Es hat sich noch nichts geändert.", text }, { status: 400 });
  return NextResponse.json({ text: out });
}
