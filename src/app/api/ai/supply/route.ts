import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { aiPlanOf } from "@/lib/ai/plan";
import { guessSupply, readSupplyPhoto } from "@/lib/ai/supply-read";
import { takeAiCall } from "@/lib/ai/usage";
import { resolveAiKey } from "@/lib/connectors";
import { currentUser } from "@/lib/session";

/**
 * Nello schlägt die Angaben zu einem Putzmittel vor: aus dem Namen (feste Regeln) oder aus einem Foto der Flasche (Sprachmodell,
 * nur mit Zugang der Firma). Gespeichert wird hier nichts: die Leitung prüft und speichert im Blatt.
 */
export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  const text = typeof body.text === "string" ? body.text.trim().slice(0, 200) : "";
  const img = body.image && typeof body.image === "object" ? (body.image as { mediaType?: unknown; data?: unknown }) : null;
  if (img) {
    const mt = typeof img.mediaType === "string" ? img.mediaType : "", data = typeof img.data === "string" ? img.data : "";
    if (!/^image\/(png|jpeg|webp)$/.test(mt) || !data || data.length > 3_500_000) return NextResponse.json({ error: "Das Foto ist zu groß oder kein Bild." }, { status: 400 });
    const key = await resolveAiKey(me.email);
    if (!key) return NextResponse.json({ error: "Für das Erkennen aus Fotos braucht Nello einen verbundenen KI-Zugang. Tippe den Namen ein, dann schlägt Nello ohne Foto vor." }, { status: 409 });
    if (!(await takeAiCall(company.id, aiPlanOf(company).dailyLimit))) return NextResponse.json({ error: "Für heute ist Nellos Kontingent aufgebraucht. Tippe den Namen ein." }, { status: 429 });
    const guess = await readSupplyPhoto({ key: key.key, companyId: company.id, mediaType: mt, data });
    if (!guess) return NextResponse.json({ error: "Auf dem Foto habe ich kein Mittel erkannt. Halte das Etikett gut ins Licht oder tippe den Namen ein." }, { status: 422 });
    return NextResponse.json({ guess });
  }
  if (!text) return NextResponse.json({ error: "Name oder Foto wird gebraucht." }, { status: 400 });
  return NextResponse.json({ guess: guessSupply(text) });
}
