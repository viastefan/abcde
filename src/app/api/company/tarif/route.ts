import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyOfOwner, saveCompanyTarif } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { TARIFE, tarifIdOf, type TarifId } from "@/lib/tarif";

/**
 * Tarif-Wechsel (nur Inhaber): Free ↔ Team ↔ Ultra.
 * Der Wechsel wird sofort gespeichert und gilt ab dann in der ganzen
 * App (Profil-Pop-up, Einstellungen, Upgrade-Flächen lesen denselben
 * Stand aus /api/company). Eine Zahlung wird NICHT vorgetäuscht:
 * Solange TEAM_PREIS_EUR_PRO_PERSON in lib/tarif.ts auf null steht,
 * läuft Team ohne Abrechnung — der Preis ist genau diese eine Zeile.
 */
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  if (user.role !== "lead") return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });
  const me = await findUser(user.email);
  const company = me ? await companyOfOwner(me.email) : null;
  if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  const ziel = String(body.tarif || "") as TarifId;
  if (ziel !== "free" && ziel !== "team" && ziel !== "ultra") {
    return NextResponse.json({ error: "Unbekannter Tarif." }, { status: 400 });
  }
  const vorher: TarifId = tarifIdOf(company);
  if (vorher === ziel) {
    return NextResponse.json({ ok: true, tarif: ziel, unchanged: true });
  }
  const saved = await saveCompanyTarif(company, ziel);
  company.tarifSeit = saved.tarifSeit;
  await recordAudit({
    actorEmail: user.email,
    actorName: user.name,
    action: "company.tarif",
    targetEmail: user.email,
    summary: `Tarif gewechselt: ${TARIFE[vorher].name} → ${TARIFE[ziel].name} (Firma ${company.name})`,
  });
  return NextResponse.json({ ok: true, tarif: ziel, tarifSeit: company.tarifSeit });
}
