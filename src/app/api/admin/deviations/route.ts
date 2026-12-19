import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { deviationsForDate } from "@/lib/planist";
import { currentUser } from "@/lib/session";

/**
 * Plan-Ist-Abgleich (Bündel 8): Soll (Plan) gegen Ist (Start) je Tag —
 * zu spät, früher gegangen, Über-/Unterzeit, fehlender Einsatz.
 * GET ?date=YYYY-MM-DD (Standard: heute).
 */
export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
  const raw = new URL(req.url).searchParams.get("date");
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const date = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : today;
  const { rows, counts } = await deviationsForDate(company, me, date);
  return NextResponse.json({ date, rows, counts });
}
