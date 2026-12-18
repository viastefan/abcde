import { NextResponse } from "next/server";
import { appBaseUrl } from "@/lib/appurl";
import { findUser, saveUser } from "@/lib/auth";
import { billingOn, bookOwnPlan, cancelOwnPlan } from "@/lib/billing";
import { companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { rateLimitOk } from "@/lib/ratelimit";
import { currentUser } from "@/lib/session";
import { proKopf, tarifFuer, tarifIdOf } from "@/lib/tarif";

/**
 * Eigenes Plus (Stefan, 15.12.2026). Eingeladene haben den Tarif ihrer Firma,
 * ohne selbst zu zahlen. Wer mehr will, bucht Plus nur für sich: ein Platz,
 * ohne Mindestpreis und Einrichtung. Die Firma bekommt davon nichts ab.
 */
async function who() {
  const session = await currentUser();
  const me = session ? await findUser(session.email) : null;
  if (!session || !me) return null;
  const company = await companyOfUser(me);
  return { session, me, company, owner: company?.ownerEmail === me.email.toLowerCase() };
}

export async function GET() {
  const w = await who();
  if (!w) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  return NextResponse.json({
    firma: tarifIdOf(w.company), gilt: tarifFuer(w.me, w.company), eigen: w.me.eigenerTarif || null,
    endet: w.me.eigenesAbo?.endsAt || null, preis: proKopf("team"),
    buchbar: !w.owner && tarifIdOf(w.company) === "free" && (billingOn() || Boolean(w.session.demo)),
  });
}

export async function POST(req: Request) {
  const w = await who();
  if (!w) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (w.owner) return NextResponse.json({ error: "Als Inhaber buchst du für die ganze Firma." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  if (body.ask === true) {
    // Die Leitung freundlich fragen: höchstens einmal am Tag, gilt dann fürs ganze Team.
    if (!w.company) return NextResponse.json({ error: "Dafür brauchst du zuerst eine Firma." }, { status: 400 });
    if (tarifIdOf(w.company) !== "free") return NextResponse.json({ error: "Deine Firma hat schon Plus, das gilt auch für dich." }, { status: 409 });
    if (await rateLimitOk(`tarif-wunsch:${w.me.email.toLowerCase()}`, 1, 24 * 60 * 60_000)) {
      await notifyUser({ userEmail: w.company.ownerEmail, companyId: w.company.id, kind: "plan.wish", title: `${w.me.name || w.me.email} wünscht sich Plus`, body: "Buchst du Plus für die Firma, ist das ganze Team automatisch dabei." });
    }
    return NextResponse.json({ ok: true, asked: true });
  }
  const on = body.on !== false;
  if (on && tarifIdOf(w.company) !== "free") return NextResponse.json({ error: "Deine Firma hat schon Plus, das gilt auch für dich." }, { status: 409 });
  if (w.session.demo) {
    await saveUser({ ...w.me, eigenerTarif: on ? "team" : undefined });
    return NextResponse.json({ ok: true });
  }
  if (!billingOn()) return NextResponse.json({ error: "Das Buchen wird gerade eingerichtet. Bald geht es hier." }, { status: 503 });
  try {
    if (!on) return NextResponse.json({ ok: true, endet: await cancelOwnPlan(w.me) });
    return NextResponse.json({ ok: true, url: await bookOwnPlan(w.me, appBaseUrl()) });
  } catch (e) {
    console.error("[billing]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Die Bezahlseite ließ sich gerade nicht öffnen. Bitte gleich noch einmal." }, { status: 502 });
  }
}
