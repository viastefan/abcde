import { appAktiv, appRegal } from "@/lib/appstore";
import { readChurn, recordChurn, churnLabel } from "@/lib/churn";
import { NextResponse } from "next/server";
import { appBaseUrl } from "@/lib/appurl";
import { recordAudit } from "@/lib/audit";
import { billingOn, bookPlan, cancelPlan, liveSub, tarifFrei } from "@/lib/billing";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers, companyOfOwner, saveCompanyTarif } from "@/lib/company";
import type { StoredUser } from "@/lib/types";
import { currentUser } from "@/lib/session";
import { garantieAktiv, garantieStarten } from "@/lib/garantie";
import { gutscheinAnFirma } from "@/lib/gutschein";
import { testFreiFuer } from "@/lib/tarif-test";
import { abrechenbareMitarbeiter, GARANTIE_EUR, GARANTIE_MONATE, monatspreis, START_GUTSCHEIN, startRabattFuer, TARIFE, tarifIdOf, type TarifId } from "@/lib/tarif";

/**
 * Tarif-Wechsel (nur Inhaber): Free ↔ Team ↔ Ultra. Er gilt für die ganze
 * Firma, das Team ist automatisch dabei (alle lesen denselben Stand aus
 * /api/company). Bezahlt wird über Stripe (lib/billing.ts), freigeschaltet
 * erst nach der Zahlung. Ohne Stripe-Schlüssel lässt sich nichts buchen; frei
 * umschalten dürfen nur die Beispiel-Firma und Adressen aus SCHIFTA_TARIF_FREI.
 * Zum Testen gibt es den Schalter TARIF_TEST_FREI=1 (lib/tarif-test.ts, Standard aus): dann wechselt jede Inhaberin
 * ohne Kasse, außer bei ihr läuft schon ein bezahltes Abo.
 * Abgerechnet wird pro Mitarbeiter (lib/tarif.ts, docs/preise.md).
 */

/**
 * Stand der Abrechnung (nur Inhaber): Tarif, abrechenbare Mitarbeiter
 * (aktive Kräfte — Admin und Kunden zählen nicht) und der Monatspreis
 * je Tarif für genau diese Anzahl. Serverseitig gezählt, nie aus dem Client.
 */
/** Eingeladene Admins führen den Alltag, Tarif und Abrechnung bleiben bei der Inhaberin: das sagt die Antwort auch so. */
async function notOwner(me: StoredUser | null) {
  if (me && (await adminCompanyOf(me))) return NextResponse.json({ error: "Tarif und Abrechnung führt nur der Inhaber der Firma." }, { status: 403 });
  return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
}

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (user.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const me = await findUser(user.email);
  const company = me ? await companyOfOwner(me.email) : null;
  if (!company) return notOwner(me);
  const mitarbeiter = abrechenbareMitarbeiter(await companyMembers(company.id), company.id);
  // Schalter „frei zum Testen": die Apps zeigen die Wahl dann direkt, ohne Preis und ohne Kasse.
  const testFrei = !user.demo && testFreiFuer({ stripe: liveSub(company), appstore: appAktiv(company) });
  return NextResponse.json({
    tarif: tarifIdOf(company),
    mitarbeiter,
    abrechnung: billingOn(),
    // Ohne Kasse keine Taste: sie hätte keine Wirkung.
    buchbar: billingOn() || Boolean(user.demo) || tarifFrei(user.email) || testFrei,
    testFrei,
    abo: company.billing?.subscriptionId ? { status: company.billing.status, interval: company.billing.interval, endsAt: company.billing.endsAt } : null,
    garantie: { aktiv: garantieAktiv(company), bis: company.garantie?.bis ?? null, preis: GARANTIE_EUR, monate: GARANTIE_MONATE },
    // Gemerkter Start-Gutschein: gilt für das erste Abo bei monatlicher Zahlung.
    gutschein: startRabattFuer(user.demo ? company : await gutscheinAnFirma(company, me)) ? { ...START_GUTSCHEIN } : null,
    // Kaufen in der iPhone-App: passende Größe je Tarif, und ob schon eines darüber läuft.
    appstore: user.demo ? null : appRegal(company, mitarbeiter),
    preise: {
      free: 0,
      team: monatspreis("team", mitarbeiter),
      ultra: monatspreis("ultra", mitarbeiter),
    },
  });
}
export async function PATCH(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (user.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const me = await findUser(user.email);
  const company = me ? await companyOfOwner(me.email) : null;
  if (!company) return notOwner(me);

  const body = await req.json().catch(() => ({}));
  const ziel = String(body.tarif || "") as TarifId;
  if (ziel !== "free" && ziel !== "team" && ziel !== "ultra") {
    return NextResponse.json({ error: "Unbekannter Tarif." }, { status: 400 });
  }
  const vorher: TarifId = tarifIdOf(company);
  if (vorher === ziel) {
    return NextResponse.json({ ok: true, tarif: ziel, unchanged: true });
  }
  // Läuft das Abo über den App Store, kann nur Apple es ändern: sonst zahlt die Firma doppelt oder kündigt ins Leere.
  if (appAktiv(company)) {
    return NextResponse.json({ error: "Dein Tarif läuft über den App Store. Ändern und kündigen kannst du ihn dort unter Abos.", appstore: true }, { status: 409 });
  }
  // Mit Stripe: Buchen geht über die Bezahlseite, Kündigen zum Ende des Zeitraums.
  // Beispiel-Firma und freigegebene Adressen schalten frei um, außer es läuft schon ein bezahltes Abo.
  // Dazu der Schalter „frei zum Testen" für alle Inhaber (TARIF_TEST_FREI). Ein Abo im App Store ist oben schon abgewiesen.
  const test = !user.demo && testFreiFuer({ stripe: liveSub(company), appstore: false });
  const frei = Boolean(user.demo) || (tarifFrei(user.email) && !liveSub(company)) || test;
  if (!frei && ziel !== "free" && !billingOn()) {
    return NextResponse.json({ error: "Das Buchen wird gerade eingerichtet. Bald geht es hier." }, { status: 503 });
  }
  if (billingOn() && !frei) {
    try {
      if (ziel === "free") {
        if (await cancelPlan(company)) {
          const reason = readChurn(body);
          if (reason) await recordChurn({ companyId: company.id, companyName: company.name, byEmail: user.email.toLowerCase(), from: vorher, via: "free", ...reason });
          return NextResponse.json({ ok: true, tarif: vorher, endet: true });
        }
      } else {
        const r = await bookPlan(await gutscheinAnFirma(company, me), ziel, body.interval === "year" ? "year" : "month", me!.email, appBaseUrl(), body.garantie === true);
        if (r.url) return NextResponse.json({ ok: true, url: r.url });
        return NextResponse.json({ ok: true, tarif: ziel });
      }
    } catch (e) {
      console.error("[billing]", e instanceof Error ? e.message : e);
      return NextResponse.json({ error: "Die Bezahlseite ließ sich gerade nicht öffnen. Bitte gleich noch einmal." }, { status: 502 });
    }
  }
  const saved = await saveCompanyTarif(company, ziel);
  if (user.demo && ziel !== "free" && body.garantie === true) await garantieStarten(company.id, "demo");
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
    summary: `Tarif gewechselt: ${TARIFE[vorher].name} → ${TARIFE[ziel].name} (Firma ${company.name})${test ? ", Test ohne Zahlung" : ""}${churn ? `, Grund: ${churnLabel(churn.reason)}` : ""}`,
  });
  return NextResponse.json({ ok: true, tarif: ziel, tarifSeit: company.tarifSeit, ...(test ? { testFrei: true } : {}) });
}
