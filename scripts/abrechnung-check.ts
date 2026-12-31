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
delete process.env.STRIPE_TAX;
delete process.env.STRIPE_TAX_RATE;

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
  assert.equal(b.billingOn(), false, "ohne Angabe zur Umsatzsteuer bleibt die Kasse zu");
  process.env.STRIPE_TAX = "ja";
  assert.equal(b.billingOn(), false);
  process.env.STRIPE_TAX = "keine";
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
  const lager: Record<string, any> = {}, codes: Record<string, any> = {};
  s.products.retrieve = async (id: string) => ({ id });
  s.coupons.retrieve = async (id: string) => { if (!lager[id]) throw new Error("fehlt"); return lager[id]; };
  s.coupons.create = async (p: any) => (lager[p.id] = p);
  s.promotionCodes.list = async ({ code }: any) => ({ data: codes[code] ? [codes[code]] : [] });
  s.promotionCodes.create = async (p: any) => (codes[p.code] = { ...p, active: true });
  s.customers.create = async () => ({ id: "cus_1" });
  s.checkout.sessions.create = async (p: any) => (calls.sessions.push(p), { url: "https://kasse.test" });
  s.subscriptions.list = async () => ({ data: subs });
  s.subscriptions.retrieve = async (id: string) => subs.find((x) => x.id === id);
  s.subscriptions.update = async (id: string, p: any) => {
    calls.updates.push(p);
    const cur = subs.find((x) => x.id === id);
    if (p.metadata) cur.metadata = p.metadata;
    if ("cancel_at_period_end" in p) cur.cancel_at_period_end = p.cancel_at_period_end;
    if ("cancel_at" in p) cur.cancel_at = p.cancel_at || null;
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

  // Im Kundenbereich gekündigt: Stripe setzt dort manchmal nur `cancel_at`. Zurücknehmen räumt genau das weg.
  await firma("f5");
  subs = [{ ...sub("sub_5", "f5", "team"), cancel_at: end }];
  await b.applySubscription(subs[0]);
  assert.ok((await read("f5")).billing?.endsAt, "Kündigung aus dem Kundenbereich ist sichtbar");
  await b.cancelPlan(await read("f5"), false);
  assert.equal(calls.updates.at(-1).cancel_at, "");
  assert.equal((await read("f5")).billing?.endsAt, undefined);

  // Ein nie bezahltes Abo ändert nichts am Tarif
  await firma("f6", { tarif: "team" });
  await b.applySubscription(sub("sub_6", "f6", "ultra", "incomplete_expired") as any);
  assert.equal((await read("f6")).tarif, "team");

  // Lastschrift über den echten Webhook-Weg: erst frei, dann platzt die erste Zahlung
  const { POST } = await import("../src/app/api/billing/webhook/route");
  const melde = async (type: string, object: any) => {
    const payload = JSON.stringify({ id: "evt", object: "event", type, data: { object } });
    const signature = s.webhooks.generateTestHeaderString({ payload, secret: "whsec_attrappe" });
    assert.equal((await POST(new Request("https://app.test", { method: "POST", body: payload, headers: { "stripe-signature": signature } }))).status, 200);
  };
  const invoices: Record<string, any> = { in_7: { id: "in_7", status: "open" } };
  s.invoices.retrieve = async (id: string) => invoices[id];
  s.invoices.voidInvoice = async (id: string) => ((invoices[id].status = "void"), invoices[id]);
  s.subscriptions.cancel = async (id: string) => { const cur = subs.find((x) => x.id === id); cur.status = "canceled"; return cur; };
  await firma("f7");
  subs = [{ ...sub("sub_7", "f7", "team"), latest_invoice: "in_7" }];
  const kasse = { id: "cs_7", subscription: "sub_7", metadata: { companyId: "f7", garantie: "1" }, payment_status: "unpaid" };
  await melde("checkout.session.completed", kasse);
  assert.equal((await read("f7")).tarif, "team", "Lastschrift unterwegs: Tarif ist schon da");
  assert.equal((await read("f7")).garantie, undefined, "die Garantie wartet auf das Geld");
  await melde("invoice.payment_failed", { billing_reason: "subscription_create", parent: { subscription_details: { subscription: "sub_7", metadata: { companyId: "f7" } } } });
  await melde("checkout.session.async_payment_failed", kasse);
  assert.equal((await read("f7")).tarif, "free", "erste Lastschrift geplatzt: Tarif wieder aus");
  assert.equal(invoices.in_7.status, "void");
  assert.equal((await read("f7")).garantie, undefined);
  // Verspätete Meldung zu einer inzwischen bezahlten Rechnung ändert nichts
  await firma("f8");
  invoices.in_8 = { id: "in_8", status: "paid" };
  subs = [{ ...sub("sub_8", "f8", "team"), latest_invoice: "in_8" }];
  const kasse8 = { id: "cs_8", subscription: "sub_8", metadata: { companyId: "f8", garantie: "1" }, payment_status: "paid" };
  await melde("checkout.session.async_payment_succeeded", kasse8);
  await melde("checkout.session.async_payment_failed", kasse8);
  assert.equal((await read("f8")).tarif, "team");
  assert.ok((await read("f8")).garantie, "Geld da: Garantie läuft");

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
  // Start-Gutschein: 10 % auf die ersten drei Monate, einmal je Firma, nur monatlich
  const { START_GUTSCHEIN, NEUSTART, neustartOffen, startRabattFuer } = await import("../src/lib/tarif");
  subs = [];
  const START = "stundello-start-10-3", kasseFuer = async (id: string, tarif: "team" | "ultra", interval: "month" | "year") => { await b.bookPlan(await read(id), tarif, interval, "chefin@test.local", "https://app.test"); return calls.sessions.at(-1); };
  const gutschein = { code: START_GUTSCHEIN.code, seit: new Date().toISOString() };
  await firma("g1", { gutschein });
  assert.deepEqual((await kasseFuer("g1", "team", "month")).discounts, [{ coupon: START }], "gemerkt: von selbst abgezogen");
  assert.equal(lager[START].duration, "repeating"); assert.equal(lager[START].duration_in_months, 3); assert.equal(lager[START].percent_off, 10);
  assert.deepEqual(lager[START].applies_to.products, ["schifta_team", "schifta_ultra"], "die Garantie bleibt voll");
  assert.equal(codes.GLASKLAR.restrictions.first_time_transaction, true);
  const jahr = await kasseFuer("g1", "team", "year");
  assert.equal(jahr.discounts ?? jahr.allow_promotion_codes, undefined, "jährlich ohne Gutschein und ohne Code-Feld");
  if (neustartOffen()) assert.deepEqual((await kasseFuer("g1", "ultra", "month")).discounts, [{ coupon: `schifta-neustart-${NEUSTART.prozent}` }], "Ultra: der höhere Neustarter-Rabatt gewinnt");
  await firma("g2");
  const offen = await kasseFuer("g2", "team", "month");
  assert.equal(offen.allow_promotion_codes, true, "ohne gemerkten Gutschein steht das Code-Feld da"); assert.equal(offen.discounts, undefined);
  // Bezahlt: eingelöst, ein zweites Mal gibt es ihn nicht
  subs = [{ ...sub("sub_g1", "g1", "team"), discounts: [{ source: { coupon: lager[START] } }] }];
  await b.applySubscription(subs[0]);
  assert.ok((await read("g1")).gutschein?.eingeloest);
  assert.equal(startRabattFuer(await read("g1")), 0);
  // Wechsel auf jährlich nimmt ihn vom Abo, Wechsel auf Ultra macht aus 10 % für drei Monate keinen Dauer-Rabatt
  await b.bookPlan(await read("g1"), "team", "year", "chefin@test.local", "https://app.test");
  assert.equal(calls.updates.at(-1).discounts, "");
  await b.bookPlan(await read("g1"), "ultra", "month", "chefin@test.local", "https://app.test");
  assert.equal("discounts" in calls.updates.at(-1), false);
  assert.equal((await read("g1")).ultraRabattProzent, undefined);
  // An der Kasse eingetippt: steht danach genauso an der Firma
  subs = [{ ...sub("sub_g2", "g2", "team"), discounts: [{ source: { coupon: lager[START] } }] }];
  await b.applySubscription(subs[0]);
  assert.ok((await read("g2")).gutschein?.eingeloest);
  // Der Neustarter-Rabatt bleibt weiter dauerhaft
  await firma("g3");
  subs = [{ ...sub("sub_g3", "g3", "ultra"), discounts: [{ source: { coupon: { id: "schifta-neustart-15", percent_off: 15, duration: "forever" } } }] }];
  await b.applySubscription(subs[0]);
  assert.equal((await read("g3")).ultraRabattProzent, 15);
  assert.equal((await read("g3")).gutschein, undefined);
  console.log("abrechnung-check: ok");
}
void main().catch((e) => { console.error(e); process.exit(1); });
