/**
 * Verbindet das echte Stripe-Konto mit Stundello: Lastschrift an, Steuersatz, Webhook, Variablen bei Vercel (Production).
 * Start per Doppelklick auf "Stripe einrichten.command", nur durch Stefan. Wiederholbar. Der Schlüssel kommt nur über
 * STRIPE_LIVE_KEY herein und geht nur an Stripe und Vercel. Wirksam wird alles erst mit dem nächsten Live-Gang.
 */
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";
import Stripe from "stripe";

const KEY = (process.env.STRIPE_LIVE_KEY || "").trim();
delete process.env.STRIPE_LIVE_KEY;
const ORDNER = process.env.VERCEL_ORDNER || "";
// Stripe folgt keiner Weiterleitung: hier muss genau die Adresse stehen, unter der die Website antwortet (stundello.de leitet nur um).
const ADRESSE = "https://stundello.com/api/billing/webhook";
const MELDUNGEN: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  "checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.async_payment_failed",
  "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted", "invoice.payment_failed",
];

class Halt extends Error {}
const rl = createInterface({ input: process.stdin, output: process.stdout });
const ja = async (frage: string) => /^j(a)?$/i.test((await rl.question(`${frage} (ja/nein) `)).trim());

/** Über die Eingabe statt als Argument, damit der Wert nicht in der Prozessliste steht. */
function setze(name: string, wert: string) {
  if (!wert) throw new Halt(`${name} fehlt, Stripe hat keinen Wert geliefert.`);
  const r = spawnSync("npx", ["--yes", "vercel", "env", "add", name, "production", "--force", "--sensitive", "--cwd", ORDNER], { input: wert, encoding: "utf8" });
  if (r.status !== 0) throw new Halt(`${name} ließ sich bei Vercel nicht eintragen: ${(r.stderr || "").split(wert).join("***").trim().split("\n").pop()}`);
  console.log(`  ✓ ${name}`);
}

async function main() {
  if (!/^(sk|rk)_live_\w+$/.test(KEY)) throw new Halt("Das ist kein Live-Schlüssel (er beginnt mit sk_live_).");
  if (!ORDNER) throw new Halt("Bitte über „Stripe einrichten.command“ starten.");
  const s = new Stripe(KEY, { timeout: 20_000, maxNetworkRetries: 2 });
  const konto = await s.accounts.retrieveCurrent();
  const name = konto.settings?.dashboard?.display_name || konto.business_profile?.name || konto.id;
  if (!konto.charges_enabled) throw new Halt(`Das Konto „${name}“ ist noch nicht freigeschaltet. Bitte erst bei Stripe die Angaben fertig ausfüllen.`);
  console.log(`\nStripe-Konto: ${name}`);
  console.log(`Auf dem Kontoauszug steht: ${konto.settings?.payments?.statement_descriptor || "noch nichts"}`);
  if (!(await ja("Ist das das Konto für Stundello?"))) throw new Halt("Es wurde nichts geändert.");
  const mitSteuer = await ja("Weist du auf deinen Rechnungen 19 % Umsatzsteuer aus? (nein = Kleinunternehmer)");
  if (!(await ja("Jetzt verbinden? Danach können Firmen echt bezahlen, sobald Stundello das nächste Mal live geht."))) throw new Halt("Es wurde nichts geändert.");

  console.log("\nBei Stripe:");
  const zahlarten = (await s.paymentMethodConfigurations.list({ limit: 100 })).data.find((c) => c.is_default && !c.application);
  if (zahlarten) {
    const neu = await s.paymentMethodConfigurations.update(zahlarten.id, { sepa_debit: { display_preference: { preference: "on" } } });
    console.log(neu.sepa_debit?.available ? "  ✓ SEPA-Lastschrift ist an" : "  ! SEPA-Lastschrift ist beantragt, Stripe hat sie noch nicht freigegeben");
  }
  let satz = "";
  if (mitSteuer) {
    const da = (await s.taxRates.list({ active: true, limit: 100 })).data.find((t) => t.metadata?.app === "stundello");
    satz = (da || (await s.taxRates.create({ display_name: "USt", percentage: 19, inclusive: false, country: "DE", metadata: { app: "stundello" } }))).id;
    console.log("  ✓ Steuersatz 19 %");
  }
  // Das Geheimnis zeigt Stripe nur beim Anlegen, deshalb bei jeder Wiederholung neu. Erst neu, dann alt weg.
  const alte = (await s.webhookEndpoints.list({ limit: 100 })).data.filter((w) => w.url === ADRESSE);
  const webhook = await s.webhookEndpoints.create({ url: ADRESSE, enabled_events: MELDUNGEN, api_version: Stripe.API_VERSION as Stripe.WebhookEndpointCreateParams.ApiVersion, description: "Stundello" });
  console.log("  ✓ Meldungen an stundello.com");

  console.log("\nBei Vercel:");
  try {
    setze("STRIPE_WEBHOOK_SECRET", webhook.secret!);
    if (mitSteuer) setze("STRIPE_TAX_RATE", satz);
    setze("STRIPE_TAX", mitSteuer ? "satz" : "keine");
    setze("STRIPE_SECRET_KEY", KEY);
  } catch (e) {
    await s.webhookEndpoints.del(webhook.id).catch(() => undefined);
    throw e;
  }
  for (const w of alte) await s.webhookEndpoints.del(w.id);
  console.log("\nFertig. Es gilt ab dem nächsten Live-Gang. Sag mir einfach „Stripe ist eingerichtet“.");
  if (!mitSteuer) console.log("Als Kleinunternehmer brauchst du den Hinweis nach § 19 UStG auf jeder Rechnung: Stripe, Einstellungen, Rechnungen, Fußzeile. Sag mir Bescheid, dann passe ich die Preisseite an.");
}
void main()
  .catch((e) => {
    console.log(`\n${e instanceof Halt ? e.message : `Das hat nicht geklappt: ${e instanceof Error ? e.message : e}\nSchick mir ein Bild von diesem Fenster.`}`);
    process.exitCode = 1;
  })
  .finally(() => rl.close());
