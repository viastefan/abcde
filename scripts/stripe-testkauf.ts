/**
 * Testkauf mit echtem Stripe, aber Spielgeld: Karte, Tarifwechsel, Kündigung und Lastschrift (gutgeschrieben und geplatzt).
 * Start per Doppelklick auf "Stripe testen.command". Der Schlüssel kommt nur über STRIPE_TEST_KEY herein und muss ein
 * Testschlüssel sein. Es laufen die echten Funktionen aus lib/billing.ts und der echte Webhook; die Meldungen holen wir
 * bei Stripe ab und stellen sie unterschrieben zu, deshalb braucht es weder eine öffentliche Adresse noch Vercel.
 * Firmen liegen nur im Arbeitsspeicher, die App und ihre Daten bleiben unberührt.
 */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import type Stripe from "stripe";

const KEY = (process.env.STRIPE_TEST_KEY || "").trim();
delete process.env.STRIPE_TEST_KEY;
if (!/^(sk|rk)_test_\w+$/.test(KEY)) {
  console.log("Das ist kein Testschlüssel (er beginnt mit sk_test_). Es wurde nichts gemacht.");
  process.exit(1);
}
const WEBHOOK = "whsec_nur_auf_diesem_mac";
Object.assign(process.env, { SCHIFTA_DATA_BACKEND: "memory", STRIPE_SECRET_KEY: KEY, STRIPE_WEBHOOK_SECRET: WEBHOOK, STRIPE_TAX: "", STRIPE_TAX_RATE: "" });
delete process.env.RESEND_API_KEY;

const warte = (s: number) => new Promise((r) => setTimeout(r, s * 1000));
const sag = (t: string) => console.log(t);
const LAUF = `test${Date.now().toString(36)}`;

async function main() {
  const b = await import("../src/lib/billing");
  const { getJson, putJson } = await import("../src/lib/store");
  const { monatspreis, GARANTIE_EUR } = await import("../src/lib/tarif");
  const { POST } = await import("../src/app/api/billing/webhook/route");
  type Company = import("../src/lib/types").Company;
  const s = b.stripe();
  const pfad = (id: string) => `tmax/companies/${id}.json`;
  const firma = async (id: string) => (await getJson<Company>(pfad(id)))!;
  const neu = async (name: string) => {
    const id = `${LAUF}-${name}`;
    await putJson(pfad(id), { id, name: `Testfirma ${name}`, inviteCode: id, ownerEmail: "chefin@test.local", createdAt: new Date().toISOString() });
    return id;
  };

  const konto = await s.accounts.retrieveCurrent();
  sag(`Testkonto: ${konto.settings?.dashboard?.display_name || konto.business_profile?.name || konto.id}`);

  // Umsatzsteuer und Lastschrift im Testkonto
  const satz = (await s.taxRates.list({ active: true, limit: 100 })).data.find((t) => t.metadata?.app === "stundello")
    || (await s.taxRates.create({ display_name: "USt", percentage: 19, inclusive: false, country: "DE", metadata: { app: "stundello" } }));
  process.env.STRIPE_TAX_RATE = satz.id;
  assert.equal(b.billingOn(), true);
  const zahlarten = (await s.paymentMethodConfigurations.list({ limit: 100 })).data.find((c) => c.is_default && !c.application);
  if (zahlarten && !zahlarten.sepa_debit?.available) await s.paymentMethodConfigurations.update(zahlarten.id, { sepa_debit: { display_preference: { preference: "on" } } });

  // Meldungen abholen und zustellen
  const seit = Math.floor(Date.now() / 1000) - 60;
  const gesehen = new Map<string, string>();
  const zustellen = async () => {
    const stapel: Stripe.Event[] = [];
    for await (const e of s.events.list({ created: { gte: seit }, limit: 100 })) stapel.push(e);
    for (const e of stapel.reverse()) {
      if (gesehen.has(e.id)) continue;
      const payload = JSON.stringify(e);
      const res = await POST(new Request("https://www.stundello.de/api/billing/webhook", { method: "POST", body: payload, headers: { "stripe-signature": s.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK }) } }));
      assert.equal(res.status, 200, `Meldung ${e.type}`);
      const o = e.data.object as { metadata?: { companyId?: string } };
      gesehen.set(e.id, `${e.type}:${o.metadata?.companyId || ""}`);
    }
  };
  const kam = (typ: string, id: string) => [...gesehen.values()].includes(`${typ}:${id}`);
  const bis = async (was: string, ok: () => Promise<boolean> | boolean, minuten: number) => {
    const ende = Date.now() + minuten * 60_000;
    for (;;) {
      await zustellen();
      if (await ok()) return sag(`  ✓ ${was}`);
      if (Date.now() > ende) throw new Error(`Nicht eingetroffen: ${was}`);
      await warte(3);
    }
  };
  const brutto = (netto: number) => Math.round(netto * 100 * 1.19);

  sag("\n1. Karte, ohne dein Zutun");
  const a = await neu("Karte");
  const kasse = await b.bookPlan(await firma(a), "team", "month", "chefin@test.local", "https://www.stundello.de");
  assert.ok(kasse.url?.startsWith("https://"), "Bezahlseite");
  sag("  ✓ Bezahlseite geht auf");
  const kunde = (await firma(a)).billing!.customerId!;
  const preis = (await s.checkout.sessions.list({ customer: kunde, limit: 1, expand: ["data.line_items"] })).data[0].line_items!.data[0].price!.id;
  const karte = await s.paymentMethods.attach("pm_card_visa", { customer: kunde });
  const abo = await s.subscriptions.create({ customer: kunde, items: [{ price: preis, quantity: 1 }], default_payment_method: karte.id, default_tax_rates: [satz.id], metadata: { companyId: a, tarif: "team" }, expand: ["latest_invoice"] });
  assert.equal((abo.latest_invoice as Stripe.Invoice).amount_paid, brutto(monatspreis("team", 1)), "Betrag der ersten Rechnung");
  sag(`  ✓ Rechnung stimmt: ${(brutto(monatspreis("team", 1)) / 100).toFixed(2).replace(".", ",")} € mit Umsatzsteuer`);
  await bis("Plus ist an", async () => (await firma(a)).tarif === "team", 2);
  assert.equal((await b.bookPlan(await firma(a), "ultra", "month", "chefin@test.local", "https://www.stundello.de")).changed, true);
  assert.equal((await firma(a)).tarif, "ultra");
  const danach = (await s.invoices.list({ customer: kunde, limit: 5 })).data;
  assert.equal(danach.length, 2, "der Wechsel wird gleich berechnet");
  assert.ok(danach[0].total > 0);
  sag("  ✓ Wechsel auf Ultra, Unterschied gleich berechnet");
  await b.cancelPlan(await firma(a));
  assert.ok((await firma(a)).billing?.endsAt);
  await b.cancelPlan(await firma(a), false);
  assert.equal((await firma(a)).billing?.endsAt, undefined);
  sag("  ✓ Kündigen und zurücknehmen");
  assert.ok((await b.portalUrl(await firma(a), "https://www.stundello.de"))?.startsWith("https://"));
  sag("  ✓ Kundenbereich mit Rechnungen geht auf");
  await s.subscriptions.cancel(abo.id);
  await bis("Nach dem Ende wieder Free", async () => (await firma(a)).tarif === "free", 2);

  const vonHand = async (name: string, iban: string, garantie: boolean) => {
    const id = await neu(name);
    const { url } = await b.bookPlan(await firma(id), "team", "month", "chefin@test.local", "https://www.stundello.de", garantie);
    sag("  Im Browser geht die Bezahlseite auf. Bitte dort:");
    sag("    - SEPA-Lastschrift wählen");
    sag(`    - IBAN:    ${iban}`);
    sag("    - Name und Adresse: irgendetwas, zum Beispiel Test, Teststraße 1, 10115 Berlin");
    sag("    - bezahlen. Es ist Spielgeld, dein Konto wird nicht berührt.");
    execFile(process.platform === "darwin" ? "open" : "xdg-open", [url!], () => undefined);
    sag(`  Falls nichts aufgeht: ${url}`);
    await bis("Kasse abgeschlossen", () => kam("checkout.session.completed", id), 15);
    return id;
  };

  sag("\n2. Lastschrift, die ankommt (dauert danach etwa drei Minuten)");
  const l = await vonHand("Lastschrift", "DE08370400440532013003", true);
  await bis("Plus ist schon an, während das Geld unterwegs ist", async () => (await firma(l)).tarif === "team", 2);
  if (!kam("checkout.session.async_payment_succeeded", l)) {
    assert.equal((await firma(l)).garantie, undefined);
    sag("  ✓ Die Wunsch-Garantie wartet noch auf das Geld");
  }
  await bis("Geld da (checkout.session.async_payment_succeeded)", () => kam("checkout.session.async_payment_succeeded", l), 15);
  assert.ok((await firma(l)).garantie);
  const r = (await s.invoices.list({ customer: (await firma(l)).billing!.customerId!, limit: 1 })).data[0];
  assert.equal(r.status, "paid");
  assert.equal(r.amount_paid, brutto(monatspreis("team", 1)) + brutto(GARANTIE_EUR), "Betrag mit Garantie");
  sag("  ✓ Rechnung bezahlt, Wunsch-Garantie läuft");

  sag("\n3. Lastschrift, die platzt (dauert danach etwa drei Minuten)");
  const p = await vonHand("geplatzt", "DE78370400440532013004", false);
  await bis("Bank lehnt ab (checkout.session.async_payment_failed)", () => kam("checkout.session.async_payment_failed", p), 15);
  await bis("Plus ist wieder aus", async () => (await firma(p)).tarif === "free", 2);
  assert.equal((await s.subscriptions.list({ customer: (await firma(p)).billing!.customerId!, limit: 5 })).data.length, 0, "kein Abo läuft weiter");
  sag("  ✓ Kein Abo läuft weiter");

  await s.subscriptions.cancel((await firma(l)).billing!.subscriptionId!);
  sag("\nTESTKAUF BESTANDEN");
}
void main().catch((e) => {
  console.log(`\nNICHT BESTANDEN: ${e instanceof Error ? e.message : e}\nSchick mir ein Bild von diesem Fenster.`);
  process.exit(1);
});
