import { NextResponse } from "next/server";
import { appBaseUrl } from "@/lib/appurl";
import { findUser } from "@/lib/auth";
import { billingOn, bookGarantie } from "@/lib/billing";
import { companyOfOwner } from "@/lib/company";
import { garantieStarten } from "@/lib/garantie";
import { currentUser } from "@/lib/session";
import { tarifIdOf } from "@/lib/tarif";

/** Wunsch-Garantie zu einem laufenden Tarif dazubuchen (nur Inhaber). Freigeschaltet wird erst nach der Zahlung. */
export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(user.email);
  const company = me ? await companyOfOwner(me.email) : null;
  if (!company) return NextResponse.json({ error: "Das bucht der Inhaber der Firma." }, { status: 403 });
  if (tarifIdOf(company) === "free") return NextResponse.json({ error: "Die Wunsch-Garantie gibt es zu Plus und Ultra dazu." }, { status: 400 });
  if (user.demo) return NextResponse.json({ ok: await garantieStarten(company.id, "demo") });
  if (!billingOn()) return NextResponse.json({ error: "Das Buchen wird gerade eingerichtet. Bald geht es hier." }, { status: 503 });
  try {
    return NextResponse.json({ url: await bookGarantie(company, me!.email, appBaseUrl()) });
  } catch (e) {
    console.error("[garantie]", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "Die Bezahlseite ließ sich gerade nicht öffnen. Bitte gleich noch einmal." }, { status: 502 });
  }
}
