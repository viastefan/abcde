/**
 * Hochstufen zum Testen, frei für alle Inhaber, ohne Zahlung (Stefan, 02.01.2027: „Hochstufen kurz für alle frei,
 * ohne Zahlen, zum Testen").
 *
 * Ein Schalter in der Umgebung des Servers: `TARIF_TEST_FREI=1`. Standard ist aus. Solange er an ist, wechselt jede
 * Inhaberin den Tarif ihrer Firma ohne Kasse (Free, Plus, Ultra, hin und zurück). Die Apps lesen `testFrei` aus
 * `GET api/company/tarif` und zeigen die Wahl dann direkt im Tarif-Blatt.
 *
 * Was der Schalter NICHT tut:
 * - Er berührt Stripe und den App Store nicht: keine Bezahlseite, kein Abo, keine Rechnung.
 * - Er gilt nie für eine Firma, bei der ein bezahltes Abo läuft (Stripe oder App Store): dort würde ein freier
 *   Wechsel Abo und Tarif auseinanderziehen.
 * - Er ändert nichts daran, wer wechseln darf: weiter nur die Inhaberin (`companyOfOwner`).
 *
 * Nach dem Test: Schalter wieder aus. Firmen, die in der Zeit gewechselt haben, behalten ihren Tarif, bis sie
 * zurückgestellt werden; jeder Wechsel steht im Protokoll (`company.tarif`, mit dem Vermerk „Test ohne Zahlung").
 * Daneben gibt es weiter `SCHIFTA_TARIF_FREI` (lib/billing) für einzelne Adressen.
 */
const AN = ["1", "true", "an", "ja", "on"];

/** Ist der Schalter gesetzt? */
export const tarifTestFrei = (env: Record<string, string | undefined> = process.env): boolean =>
  AN.includes((env.TARIF_TEST_FREI || "").trim().toLowerCase());

/** Gilt der freie Wechsel für diese Firma? Nie neben einem laufenden, bezahlten Abo. */
export function testFreiFuer(abo: { stripe: boolean; appstore: boolean }, env: Record<string, string | undefined> = process.env): boolean {
  return tarifTestFrei(env) && !abo.stripe && !abo.appstore;
}
