import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { absencePath } from "@/lib/planning";
import { currentUser } from "@/lib/session";
import { getJson, putFile, putJson } from "@/lib/store";
import type { Absence } from "@/lib/types";

const d = (v: string) => v.split("-").reverse().join(".");

/**
 * Krankmeldung hochladen (14.12.2026): Foto oder PDF zu einer
 * Krank-Abwesenheit. Nur die Person selbst (oder die Leitung) hängt etwas
 * an; die Leitung bekommt einen Hinweis.
 */
export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  const body = (await req.json().catch(() => ({}))) as { id?: string; dataUrl?: string; name?: string };
  const absence = body.id ? await getJson<Absence>(absencePath(company.id, String(body.id))) : null;
  if (!absence) return NextResponse.json({ error: "Eintrag nicht gefunden." }, { status: 404 });
  const isLead = Boolean(await adminCompanyOf(me));
  if (absence.userEmail.toLowerCase() !== me.email.toLowerCase() && !isLead) {
    return NextResponse.json({ error: "Das ist nicht deine Abwesenheit." }, { status: 403 });
  }
  if (absence.kind !== "krank") return NextResponse.json({ error: "Nur für Krankmeldungen." }, { status: 400 });
  const m = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,(.+)$/.exec(String(body.dataUrl || ""));
  if (!m) return NextResponse.json({ error: "Bitte ein Foto (JPG, PNG) oder PDF wählen." }, { status: 400 });
  const buffer = Buffer.from(m[2], "base64");
  if (buffer.length > 3_500_000) return NextResponse.json({ error: "Die Datei ist zu groß (höchstens 3,5 MB)." }, { status: 413 });
  const ext = m[1] === "application/pdf" ? "pdf" : m[1].includes("png") ? "png" : m[1].includes("webp") ? "webp" : "jpg";
  const url = await putFile(
    `tmax/absfiles/${company.id}/${encodeURIComponent(absence.userEmail)}/${randomUUID()}.${ext}`,
    buffer,
    m[1],
  );
  if (!url) return NextResponse.json({ error: "Der Upload ist hier nicht verfügbar." }, { status: 503 });
  const updated: Absence = {
    ...absence,
    attachment: { url, name: String(body.name || `Krankmeldung.${ext}`).slice(0, 120), mime: m[1], uploadedAt: new Date().toISOString() },
  };
  await putJson(absencePath(company.id, absence.id), updated);
  await recordAudit({
    actorEmail: me.email,
    actorName: me.name,
    targetEmail: absence.userEmail,
    action: "absence.create",
    summary: `Krankmeldung hochgeladen: ${absence.userName} · ${d(absence.from)} bis ${d(absence.to)}`,
  });
  if (absence.userEmail.toLowerCase() === me.email.toLowerCase() && company.ownerEmail.toLowerCase() !== me.email.toLowerCase()) {
    await notifyUser({
      userEmail: company.ownerEmail,
      companyId: company.id,
      kind: "absence.request",
      title: `Krankmeldung von ${me.name}`,
      body: `${d(absence.from)} bis ${d(absence.to)}: die Krankmeldung liegt jetzt im Antrag.`,
    });
  }
  return NextResponse.json({ absence: updated });
}
