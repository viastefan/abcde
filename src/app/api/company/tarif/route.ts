import { readChurn, recordChurn, churnLabel } from "@/lib/churn";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfOwner, saveCompanyTarif } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { abrechenbareMitarbeiter, monatspreis, TARIFE, tarifIdOf, type TarifId } from "@/lib/tarif";

/**
 * Tarif-Wechsel (nur Inhaber): Free ↔ Team ↔ Ultra.
 * Der Wechsel wird sofort gespeichert und gilt ab dann in der ganzen
 * App (Profil-Pop-up, Einstellungen, Upgrade-Flächen lesen denselben
 * Stand aus /api/company). Eine Zahlung wird NICHT vorgetäuscht:
 * Abgerechnet wird pro Mitarbeiter (lib/tarif.ts, docs/preise.md).
 */

/**
 * Stand der Abrechnung (nur Inhaber): Tarif, abrechenbare Mitarbeiter
 * (aktive Kräfte — Admin und Kunden zählen nicht) und der Monatspreis
 * je Tarif für genau diese Anzahl. Serverseitig gezählt, nie aus dem Client.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  if (user.role !== "lead") return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });
  const me = await findUser(user.email);
  const company = me ? await companyOfOwner(me.email) : null;
  if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
  const mitarbeiter = abrechenbareMitarbeiter(await companyMembers(company.id), company.id);
  return NextResponse.json({
    tarif: tarifIdOf(company),
    mitarbeiter,
    preise: {
      free: 0,
      team: monatspreis("team", mitarbeiter),
      ultra: monatspreis("ultra", mitarbeiter),
    },
  });
}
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
  const churn = ziel === "free" ? readChurn(body) : null;
  if (churn) {
    await recordChurn({ companyId: company.id, companyName: company.name, byEmail: user.email.toLowerCase(), from: vorher, via: "free", ...churn });
  }
  company.tarifSeit = saved.tarifSeit;
  await recordAudit({
    actorEmail: user.email,
    actorName: user.name,
    action: "company.tarif",
    targetEmail: user.email,
    summary: `Tarif gewechselt: ${TARIFE[vorher].name} → ${TARIFE[ziel].name} (Firma ${company.name})${churn ? `, Grund: ${churnLabel(churn.reason)}` : ""}`,
  });
  return NextResponse.json({ ok: true, tarif: ziel, tarifSeit: company.tarifSeit });
}
