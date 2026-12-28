/**
 * Schickt jeden Aufruf aus lib/billing.ts an stripe-mock, die Attrappe von Stripe selbst. Sie kennt die echten
 * Aufrufformen und lehnt falsche oder unbekannte Felder ab. Ohne Netz, ohne Konto:
 *   go install github.com/stripe/stripe-mock@latest && stripe-mock -http-port 12111 &
 *   npx tsx scripts/stripe-formen.ts
 * Sie merkt sich nichts und bezahlt nichts; das macht scripts/stripe-testkauf.ts.
 */
import http from "node:http";
import Stripe from "stripe";

process.env.SCHIFTA_DATA_BACKEND = "memory";
process.env.STRIPE_SECRET_KEY = "sk_test_attrappe";
process.env.STRIPE_WEBHOOK_SECRET = "whsec_attrappe";

async function main() {
  const b = await import("../src/lib/billing");
  const { putJson } = await import("../src/lib/store");
  type Company = import("../src/lib/types").Company;
  // Der Client aus lib/billing.ts, nur mit anderem Ziel.
  const ziel = new Stripe("sk_test_attrappe", { host: "127.0.0.1", port: 12111, protocol: "http", httpAgent: new http.Agent(), maxNetworkRetries: 0 });
  const s = b.stripe() as any;
  s._api = (ziel as any)._api;
  let fehler = 0;
  s.on("response", (r: any) => {
    if (r.status < 400) return console.log(`ok    ${r.method} ${r.path.split("?")[0]}`);
    fehler++;
    console.log(`FALSCH ${r.status} ${r.method} ${r.path}`);
  });
  const c = { id: "f", name: "Firma", inviteCode: "f", ownerEmail: "a@test.local", createdAt: new Date().toISOString() } as Company;
  const lauf = async (name: string, f: () => Promise<unknown>) => {
    console.log(`\n${name}`);
    await f().catch((e) => { fehler++; console.log(`FALSCH ${e.message}`); });
  };
  await putJson("tmax/companies/f.json", c);
  const mitAbo = { ...c, billing: { customerId: "cus_1", subscriptionId: "sub_1", status: "active" } } as Company;
  for (const steuer of [{ STRIPE_TAX_RATE: "txr_1", STRIPE_TAX: "" }, { STRIPE_TAX_RATE: "", STRIPE_TAX: "auto" }]) {
    Object.assign(process.env, steuer);
    await lauf("Plus buchen, mit Garantie", () => b.bookPlan(c, "team", "month", "a@test.local", "https://app.test", true));
    await lauf("Ultra buchen, Jahr", () => b.bookPlan(c, "ultra", "year", "a@test.local", "https://app.test"));
    await lauf("Garantie einzeln", () => b.bookGarantie(c, "a@test.local", "https://app.test"));
  }
  const leer = s.prices.list;
  s.prices.list = async () => ({ data: [] });
  await lauf("Preis neu anlegen", () => b.bookPlan(c, "ultra", "month", "a@test.local", "https://app.test"));
  s.prices.list = leer;
  await lauf("Tarif wechseln", () => b.bookPlan(mitAbo, "ultra", "month", "a@test.local", "https://app.test"));
  await lauf("Kündigen", () => b.cancelPlan(mitAbo));
  await lauf("Kündigung zurücknehmen", () => b.cancelPlan(mitAbo, false));
  await lauf("Kündigung aus dem Kundenbereich zurücknehmen", () => s.subscriptions.update("sub_1", { cancel_at: "" }));
  s.billingPortal.configurations.list = async () => ({ data: [] });
  await lauf("Kundenbereich", () => b.portalUrl(mitAbo, "https://app.test"));
  await lauf("Erste Lastschrift geplatzt", () => b.firstPaymentFailed("sub_1"));
  await lauf("Rechnung schließen", () => s.invoices.voidInvoice("in_1"));
  // Was die beiden Doppelklick-Skripte zusätzlich aufrufen
  await lauf("Einrichten", async () => {
    await s.accounts.retrieveCurrent();
    await s.taxRates.create({ display_name: "USt", percentage: 19, inclusive: false, country: "DE", metadata: { app: "stundello" } });
    await s.paymentMethodConfigurations.list({ limit: 100 });
    await s.paymentMethodConfigurations.update("pmc_1", { sepa_debit: { display_preference: { preference: "on" } } });
    // Ohne api_version: die Liste der Attrappe hinkt dort hinterher, die Typen von Stripe kennen die Version.
    await s.webhookEndpoints.create({ url: "https://www.stundello.de/api/billing/webhook", enabled_events: ["checkout.session.async_payment_failed"], description: "Stundello" });
    await s.webhookEndpoints.del("we_1");
  });
  await lauf("Testkauf", async () => {
    await s.checkout.sessions.list({ customer: "cus_1", limit: 1, expand: ["data.line_items"] });
    await s.paymentMethods.attach("pm_card_visa", { customer: "cus_1" });
    await s.subscriptions.create({ customer: "cus_1", items: [{ price: "price_1", quantity: 1 }], default_payment_method: "pm_1", default_tax_rates: ["txr_1"], metadata: { companyId: "f", tarif: "team" }, expand: ["latest_invoice"] });
    await s.events.list({ created: { gte: 1 }, limit: 100 });
  });
  console.log(fehler ? `\nstripe-formen: ${fehler} Fehler` : "\nstripe-formen: ok");
  process.exit(fehler ? 1 : 0);
}
void main();
