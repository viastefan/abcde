import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyOfOwner } from "@/lib/company";
import { correctionInstant, correctionPath, listCorrections } from "@/lib/corrections";
import { notifyUser } from "@/lib/notify";
import { currentUser } from "@/lib/session";
import { getJson, putJson } from "@/lib/store";
import type { Company, Shift, TimeCorrection } from "@/lib/types";

/**
 * Admin-Freigabe der Zeit-Nachträge (Bündel 10): Ausstehende Anträge
 * stehen über den Zeiten; Freigabe erzeugt die Schicht (lateEntry,
 * Pausen-Dauer als feste Größe) im Stundenzettel der Kraft, Ablehnung
 * braucht einen kurzen Hinweis und erzeugt nichts.
 */

const shiftPath = (email: string, id: string) =>
  `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/${id}.json`;

async function ownCompany(): Promise<
  | { user: NonNullable<Awaited<ReturnType<typeof currentUser>>>; company: Company }
  | { error: NextResponse }
> {
  const user = await currentUser();
  if (!user) return { error: NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 }) };
  if (user.role !== "lead") {
    return { error: NextResponse.json({ error: "Nur für Admins." }, { status: 403 }) };
  }
  const me = await findUser(user.email);
  const company = me ? await companyOfOwner(me.email) : null;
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
  const correction = await getJson<TimeCorrection>(correctionPath(company.id, id));
  if (!correction) return NextResponse.json({ error: "Nachtrag nicht gefunden." }, { status: 404 });
  if (correction.status !== "ausstehend") {
    return NextResponse.json({ error: "Dieser Nachtrag ist schon entschieden." }, { status: 409 });
  }

  const now = new Date().toISOString();
  let shiftId: string | undefined;
  if (decision === "freigegeben") {
    // Die Schicht entsteht erst jetzt — als „nachgetragen" markiert,
    // Pausen-Dauer als feste Größe (keine erfundenen Von–Bis-Zeiten).
    const shift: Shift = {
      id: randomUUID(),
      userEmail: correction.userEmail,
      status: "done",
      startAt: correctionInstant(correction.date, correction.startTime),
      endAt: correctionInstant(correction.date, correction.endTime),
      breaks: [],
      drives: [],
      label: correction.label,
      note: `Nachtrag: ${correction.reason}`,
      breakMinutesFixed: correction.breakMinutes > 0 ? correction.breakMinutes : undefined,
      lateEntry: true,
      correctionId: correction.id,
      approval: { status: "freigegeben", by: user.email, byName: user.name, at: now },
      createdAt: now,
    };
    await putJson(shiftPath(correction.userEmail, shift.id), shift);
    shiftId = shift.id;
  }

  const updated: TimeCorrection = {
    ...correction,
    status: decision,
    decidedBy: user.email,
    decidedByName: user.name,
    decidedAt: now,
    decisionNote: note,
    shiftId,
  };
  await putJson(correctionPath(company.id, id), updated);
  await recordAudit({
    actorEmail: user.email,
    actorName: user.name,
    targetEmail: correction.userEmail,
    action: "correction.decide",
    summary: `Zeit-Nachtrag von ${correction.userName} (${correction.date} ${correction.startTime}–${correction.endTime} Uhr) ${decision}${note ? ` — „${note}"` : ""}.`,
  });
  if (correction.userEmail.toLowerCase() !== user.email.toLowerCase()) {
    await notifyUser({
      userEmail: correction.userEmail,
      companyId: company.id,
      kind: "correction.decision",
      title: decision === "freigegeben" ? "Nachtrag freigegeben" : "Nachtrag abgelehnt",
      body:
        decision === "freigegeben"
          ? `Deine Zeit vom ${correction.date} (${correction.startTime}–${correction.endTime} Uhr) steht jetzt im Stundenzettel.`
          : `Dein Nachtrag vom ${correction.date} wurde abgelehnt: „${note}"`,
    });
  }
  return NextResponse.json({ correction: updated, shiftId });
}
