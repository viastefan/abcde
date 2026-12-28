import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { rateLimitOk } from "@/lib/ratelimit";
import { currentUser } from "@/lib/session";
import { tarifIdOf } from "@/lib/tarif";

/**
 * Mein Tarif als Teammitglied: immer der Tarif der Firma, ohne selbst zu zahlen. Buchen kann nur die
 * Inhaberin (api/company/tarif), hier lässt sie sich höchstens darum bitten.
 */
async function who() {
  const session = await currentUser();
  const me = session ? await findUser(session.email) : null;
  if (!me) return null;
  return { me, company: await companyOfUser(me) };
}

export async function GET() {
  const w = await who();
  if (!w) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  return NextResponse.json({ firma: tarifIdOf(w.company) });
}

export async function POST(req: Request) {
  const w = await who();
  if (!w) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (w.company?.ownerEmail === w.me.email.toLowerCase()) return NextResponse.json({ error: "Als Inhaber buchst du für die ganze Firma." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  if (body.ask !== true) return NextResponse.json({ error: "Plus und Ultra bucht die Firma. Das Team ist dann automatisch dabei." }, { status: 403 });
  // Die Leitung freundlich fragen: höchstens einmal am Tag, gilt dann fürs ganze Team.
  if (!w.company) return NextResponse.json({ error: "Dafür brauchst du zuerst eine Firma." }, { status: 400 });
  if (tarifIdOf(w.company) !== "free") return NextResponse.json({ error: "Deine Firma hat schon Plus, das gilt auch für dich." }, { status: 409 });
  if (await rateLimitOk(`tarif-wunsch:${w.me.email.toLowerCase()}`, 1, 24 * 60 * 60_000)) {
    // Der Text erscheint auch in der iPhone-App: nie sagen, wo oder wie man bucht (Apple 3.1.1).
    await notifyUser({ userEmail: w.company.ownerEmail, companyId: w.company.id, kind: "plan.wish", title: `${w.me.name || w.me.email} wünscht sich Plus`, body: "Plus gilt immer für die ganze Firma, das Team ist automatisch dabei." });
  }
  return NextResponse.json({ ok: true, asked: true });
}
