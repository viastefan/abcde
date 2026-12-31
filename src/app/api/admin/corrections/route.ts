import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf } from "@/lib/company";
import { listCorrections } from "@/lib/corrections";
import { decideCorrection, tellCorrection } from "@/lib/correction-decide";
import { currentUser } from "@/lib/session";
import type { Company } from "@/lib/types";

/**
 * Admin-Freigabe der Zeit-Nachträge (Bündel 10): Ausstehende Anträge
 * stehen über den Zeiten; Freigabe erzeugt die Schicht (lateEntry,
 * Pausen-Dauer als feste Größe) im Stundenzettel der Kraft, Ablehnung
 * braucht einen kurzen Hinweis und erzeugt nichts.
 */

async function ownCompany(): Promise<
  | { user: NonNullable<Awaited<ReturnType<typeof currentUser>>>; company: Company }
  | { error: NextResponse }
> {
  const user = await currentUser();
  if (!user) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  if (user.role !== "lead") {
    return { error: NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 }) };
  }
  const me = await findUser(user.email);
  const company = me ? await adminCompanyOf(me) : null;
  if (!company) {
    return { error: NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 }) };
  }
  return { user, company };
}

/** Alle Nachträge der Firma (ausstehende zuerst). */
export async function GET() {
  const gate = await ownCompany();
  if ("error" in gate) return gate.error;
  const all = await listCorrections(gate.company.id);
  const corrections = [
    ...all.filter((c) => c.status === "ausstehend"),
    ...all.filter((c) => c.status !== "ausstehend"),
  ];
  return NextResponse.json({ corrections });
}

/** Entscheiden: { id, decision: "freigegeben" | "abgelehnt", note? } */
export async function PATCH(req: Request) {
  const gate = await ownCompany();
  if ("error" in gate) return gate.error;
  const { user, company } = gate;
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const decision = body.decision === "freigegeben" ? "freigegeben" : body.decision === "abgelehnt" ? "abgelehnt" : null;
  const note =
    typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 300) : undefined;
  if (!id || !decision) {
    return NextResponse.json({ error: "Antrag und Entscheidung werden gebraucht." }, { status: 400 });
  }
  if (decision === "abgelehnt" && !note) {
    return NextResponse.json({ error: "Bei Ablehnung bitte einen kurzen Hinweis angeben." }, { status: 400 });
  }
  const result = await decideCorrection({ companyId: company.id, id, decision, note, actor: { email: user.email, name: user.name } });
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  const correction = result.correction;
  const updated = result.correction;
  const shiftId = result.shiftId;

  await tellCorrection(company, user, correction, decision, note);
  return NextResponse.json({ correction: updated, shiftId });
}
