/**
 * Prüft den Bezahl-Ablauf der Firmen-Tarife gegen eine Attrappe von Stripe, ohne Netz und ohne Konto:
 *   npx tsx scripts/abrechnung-check.ts
 * Ersetzt keinen Testkauf mit echtem Stripe-Testschlüssel (Aufrufformen, Steuer, Bezahlseite).
 */
import assert from "node:assert/strict";

process.env.SCHIFTA_DATA_BACKEND = "memory";
delete process.env.STRIPE_SECRET_KEY;
delete process.env.STRIPE_WEBHOOK_SECRET;
delete process.env.SCHIFTA_TARIF_FREI;

async function main() {
  const b = await import("../src/lib/billing");
  const { getJson, putJson } = await import("../src/lib/store");
  const { monatspreis, JAHR_BEZAHLTE_MONATE } = await import("../src/lib/tarif");
  const { saveCompanyTarif } = await import("../src/lib/company");
  type Company = import("../src/lib/types").Company;
  const path = (id: string) => `tmax/companies/${id}.json`;
  const read = async (id: string) => (await getJson<Company>(path(id)))!;
  const firma = async (id: string, extra: Partial<Company> = {}) => {
    await putJson(path(id), { id, name: id, inviteCode: id, ownerEmail: "chefin@test.local", createdAt: new Date().toISOString(), ...extra });
    return read(id);
  };

  // Schalter
  assert.equal(b.billingOn(), false);
  process.env.STRIPE_SECRET_KEY = "sk_test_attrappe";
  assert.equal(b.billingOn(), false, "ohne Webhook-Schlüssel bleibt die Kasse zu");
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_attrappe";
  assert.equal(b.billingOn(), true);
  assert.equal(b.tarifFrei("a@b.de"), false);
  assert.equal(b.tarifFrei(""), false);
  process.env.SCHIFTA_TARIF_FREI = "a@b.de, Chef@Firma.de,";
  assert.equal(b.tarifFrei("A@b.de") && b.tarifFrei("chef@firma.de"), true);
  assert.equal(b.tarifFrei("") || b.tarifFrei("x@b.de"), false);

  // Die Stufen bei Stripe rechnen auf den Cent wie monatspreis()
  for (const tarif of ["team", "ultra"] as const)
    for (const [interval, k] of [["month", 1], ["year", JAHR_BEZAHLTE_MONATE]] as const)
      for (let n = 1; n <= 120; n++) {
        let sum = 0;
        let from = 0;
        for (const s of b.tiersOf(tarif, interval)) {
          const to = s.up_to === "inf" ? Infinity : s.up_to;
          if (n > from) sum += (s.flat_amount ?? 0) + (Math.min(n, to) - from) * (s.unit_amount ?? 0);
          from = to;
        }
        assert.equal(sum, Math.round(monatspreis(tarif, n) * 100) * k, `${tarif} ${interval} ${n}`);
      }

  // Attrappe
  const calls = { sessions: [] as any[], updates: [] as any[] };
  let subs: any[] = [];
  const s = b.stripe() as any;
  s.prices.list = async () => ({ data: [{ id: "price_1" }] });
  s.customers.create = async () => ({ id: "cus_1" });
  s.checkout.sessions.create = async (p: any) => (calls.sessions.push(p), { url: "https://kasse.test" });
  s.subscriptions.list = async () => ({ data: subs });
  s.subscriptions.retrieve = async (id: string) => subs.find((x) => x.id === id);
  s.subscriptions.update = async (id: string, p: any) => {
    calls.updates.push(p);
    const cur = subs.find((x) => x.id === id);
    if (p.metadata) cur.metadata = p.metadata;
    if ("cancel_at_period_end" in p) cur.cancel_at_period_end = p.cancel_at_period_end;
    return cur;
  };
  const end = Math.floor(Date.now() / 1000) + 86_400;
  const sub = (id: string, companyId: string, tarif: string, status = "active") => ({ id, status, customer: "cus_1", cancel_at_period_end: false, metadata: { companyId, tarif }, items: { data: [{ id: "si_1", quantity: 1, current_period_end: end, price: { recurring: { interval: "month" } } }] } });
  const buche = async (id: string, tarif: "team" | "ultra") => b.bookPlan(await read(id), tarif, "month", "chefin@test.local", "https://app.test");

  // Buchen: erst die Kasse, noch nicht freigeschaltet
  await firma("f1", { cancelledAt: "2026-01-01", cancelEffectiveAt: "2026-01-31" });
  assert.equal((await buche("f1", "team")).url, "https://kasse.test");
  assert.equal((await read("f1")).tarif, undefined, "ohne Zahlung kein Plus");
  assert.equal(calls.sessions[0].subscription_data.metadata.companyId, "f1");

  // Bezahlt, Meldung noch unterwegs: ein zweiter Klick ergibt kein zweites Abo
  subs = [sub("sub_1", "f1", "team")];
  assert.equal((await buche("f1", "team")).changed, true);
  assert.equal(calls.sessions.length, 1);
  assert.equal((await read("f1")).tarif, "team");
  assert.equal((await read("f1")).cancelEffectiveAt, undefined, "neu gebucht hebt die alte Kündigung auf");

  // Wechsel auf Ultra gilt sofort, Kündigung erst zum Ende des bezahlten Zeitraums
  await buche("f1", "ultra");
  assert.equal((await read("f1")).tarif, "ultra");
  assert.equal(await b.cancelPlan(await read("f1")), true);
  assert.equal((await read("f1")).tarif, "ultra");
  assert.ok((await read("f1")).billing?.endsAt);
  subs[0].status = "canceled";
  await b.applySubscription(subs[0]);
  assert.equal((await read("f1")).tarif, "free", "nach dem Ende zurück auf Free");

  // Ein Abo ohne Firma (altes „nur für dich") schaltet nichts frei
  await b.applySubscription({ ...sub("sub_p", "", "team"), metadata: { person: "x@test.local" } } as any);

  // Kündigung ohne Stripe-Abo: erst nach der Frist zurück auf Free
  const spaeter = new Date(Date.now() + 60_000).toISOString();
  assert.equal(await b.endExpired(await firma("f2", { tarif: "team", cancelEffectiveAt: spaeter })), false);
  assert.equal(await b.endExpired(await read("f2"), Date.now() + 120_000), true);
  assert.equal((await read("f2")).tarif, "free");
  assert.equal(await b.endExpired(await firma("f3", { tarif: "team", cancelEffectiveAt: "2026-01-31", billing: { subscriptionId: "sub_3", status: "active" } })), false, "laufendes Abo beendet Stripe selbst");
  await saveCompanyTarif(await firma("f4", { cancelledAt: "2026-01-01", cancelEffectiveAt: "2026-01-31" }), "team");
  assert.equal(await b.endExpired(await read("f4")), false, "frei gebucht nach alter Kündigung bleibt");
  console.log("abrechnung-check: ok");
}
void main().catch((e) => { console.error(e); process.exit(1); });
