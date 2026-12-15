/**
 * Abrechnung über Stripe (Stefan, 15.12.2026). Ohne `STRIPE_SECRET_KEY` bleibt
 * alles wie bisher: Der Tarif wird nur gemerkt, nichts abgerechnet.
 *
 * Preise kommen allein aus lib/tarif.ts. Passend dazu wird der Stripe-Preis bei
 * Bedarf einmal angelegt und über seinen `lookup_key` wiedergefunden; ändert sich
 * ein Betrag in tarif.ts, entsteht ein neuer Preis und laufende Abos behalten
 * ihren alten. Abgerechnet wird je aktiver Kraft (`quantity`), gestaffelt, mit
 * Mindestpreis, genau so wie `monatspreis()` rechnet.
 *
 * Umgebung: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET und für die Steuer entweder
 * STRIPE_TAX=auto (Stripe Tax) oder STRIPE_TAX_RATE=txr_… (fester Satz).
 */
import Stripe from "stripe";
import { companyById, companyMembers } from "./company";
import { updateJson } from "./store";
import {
  abrechenbareMitarbeiter, JAHR_BEZAHLTE_MONATE, STAFFEL_AB, TARIFE, TEAM_MINDEST_EUR, TEAM_PREIS_EUR_PRO_PERSON, TEAM_STAFFEL_EUR,
  ULTRA_MINDEST_EUR, ULTRA_PREIS_EUR_PRO_PERSON, ULTRA_STAFFEL_EUR, ultraRabattFuer, type TarifId,
} from "./tarif";
import type { Company } from "./types";

export type Paid = Exclude<TarifId, "free">;
export type Interval = "month" | "year";

let client: Stripe | null = null;
export const billingOn = () => Boolean(process.env.STRIPE_SECRET_KEY?.trim());
export function stripe(): Stripe {
  if (!client) client = new Stripe(process.env.STRIPE_SECRET_KEY!.trim());
  return client;
}

const cents = (eur: number) => Math.round(eur * 100);

/** Stufen so, dass Stripe auf den Cent dasselbe rechnet wie monatspreis(). */
export function tiersOf(tarif: Paid, interval: Interval): Stripe.PriceCreateParams.Tier[] {
  const k = interval === "year" ? JAHR_BEZAHLTE_MONATE : 1;
  const full = cents((tarif === "ultra" ? ULTRA_PREIS_EUR_PRO_PERSON : TEAM_PREIS_EUR_PRO_PERSON) ?? 0);
  const less = cents(tarif === "ultra" ? ULTRA_STAFFEL_EUR : TEAM_STAFFEL_EUR);
  const min = cents(tarif === "ultra" ? ULTRA_MINDEST_EUR : TEAM_MINDEST_EUR);
  const covered = Math.max(1, Math.floor(min / full));
  const step = (covered + 1) * full - min;
  const tiers: Stripe.PriceCreateParams.Tier[] = [{ up_to: covered, flat_amount: min * k, unit_amount: 0 }];
  // Die erste Person über dem Mindestpreis zahlt nur die Differenz.
  if (step !== full) tiers.push({ up_to: covered + 1, unit_amount: step * k });
  tiers.push({ up_to: STAFFEL_AB - 1, unit_amount: full * k }, { up_to: "inf", unit_amount: less * k });
  return tiers;
}

async function priceFor(tarif: Paid, interval: Interval): Promise<string> {
  const tiers = tiersOf(tarif, interval);
  const key = `schifta_${tarif}_${interval}_${tiers.map((t) => `${t.up_to}-${t.flat_amount ?? 0}-${t.unit_amount ?? 0}`).join("_")}`;
  const found = await stripe().prices.list({ lookup_keys: [key], active: true, limit: 1 });
  if (found.data[0]) return found.data[0].id;
  const id = `schifta_${tarif}`;
  const product = await stripe().products.retrieve(id).catch(() => null);
  if (!product) await stripe().products.create({ id, name: `Schifta ${TARIFE[tarif].name}`, unit_label: "Mitarbeiter", metadata: { app: "schifta" } });
  const price = await stripe().prices.create(
    { product: id, currency: "eur", billing_scheme: "tiered", tiers_mode: "graduated", tiers, recurring: { interval, usage_type: "licensed" }, tax_behavior: "exclusive", lookup_key: key },
    { idempotencyKey: key },
  );
  return price.id;
}

async function couponFor(percent: number): Promise<string> {
  const id = `schifta-ultra-neu-${percent}`;
  const have = await stripe().coupons.retrieve(id).catch(() => null);
  if (!have) await stripe().coupons.create({ id, percent_off: percent, duration: "forever", name: `Neukunden-Preis −${percent} %` });
  return id;
}

export async function seatsOf(company: Company): Promise<number> {
  return Math.max(1, abrechenbareMitarbeiter(await companyMembers(company.id), company.id));
}

async function keep(companyId: string, patch: Partial<Company>): Promise<void> {
  await updateJson<Company>(`tmax/companies/${companyId}.json`, (cur) => (cur ? { ...cur, ...patch } : undefined));
}

const liveSub = (company: Company) => company.billing?.subscriptionId && ["active", "trialing", "past_due"].includes(company.billing.status || "");

/**
 * Tarif buchen. Läuft schon ein Abo, wird es umgestellt (anteilig verrechnet);
 * sonst geht es zur Stripe-Bezahlseite. Freigeschaltet wird erst per Webhook.
 */
export async function bookPlan(company: Company, tarif: Paid, interval: Interval, email: string, origin: string): Promise<{ url?: string; changed?: boolean }> {
  const [price, quantity] = await Promise.all([priceFor(tarif, interval), seatsOf(company)]);
  if (liveSub(company)) {
    const sub = await stripe().subscriptions.retrieve(company.billing!.subscriptionId!);
    await stripe().subscriptions.update(sub.id, {
      items: [{ id: sub.items.data[0].id, price, quantity }],
      metadata: { companyId: company.id, tarif },
      cancel_at_period_end: false,
      proration_behavior: "create_prorations",
    });
    return { changed: true };
  }
  let customer = company.billing?.customerId;
  if (!customer) {
    customer = (await stripe().customers.create({ name: company.name, email, metadata: { companyId: company.id } }, { idempotencyKey: `customer-${company.id}` })).id;
    await keep(company.id, { billing: { ...(company.billing || {}), customerId: customer } });
  }
  const rabatt = tarif === "ultra" && interval === "month" ? ultraRabattFuer(company) : 0;
  const auto = process.env.STRIPE_TAX === "auto";
  const rate = process.env.STRIPE_TAX_RATE?.trim();
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    customer_update: { name: "auto", address: "auto" },
    line_items: [{ price, quantity }],
    ...(rabatt ? { discounts: [{ coupon: await couponFor(rabatt) }] } : {}),
    billing_address_collection: "required",
    tax_id_collection: { enabled: true },
    ...(auto ? { automatic_tax: { enabled: true } } : {}),
    subscription_data: { metadata: { companyId: company.id, tarif }, ...(!auto && rate ? { default_tax_rates: [rate] } : {}) },
    client_reference_id: company.id,
    locale: "auto",
    success_url: `${origin}/app?tarif=gebucht`,
    cancel_url: `${origin}/app?tarif=abgebrochen`,
  });
  return { url: session.url || undefined };
}

/** Rechnungen, Zahlungsart, kündigen: Stripe-Kundenbereich. */
export async function portalUrl(company: Company, origin: string): Promise<string | null> {
  if (!company.billing?.customerId) return null;
  return (await stripe().billingPortal.sessions.create({ customer: company.billing.customerId, return_url: `${origin}/app` })).url;
}

/** Zum Ende des bezahlten Zeitraums kündigen (oder das zurücknehmen); bis dahin bleibt der Tarif. */
export async function cancelPlan(company: Company, end = true): Promise<boolean> {
  if (!liveSub(company)) return false;
  await stripe().subscriptions.update(company.billing!.subscriptionId!, { cancel_at_period_end: end });
  return true;
}

/** Stand eines Abos an der Firma festhalten: die eine Stelle, die freischaltet. */
export async function applySubscription(sub: Stripe.Subscription): Promise<void> {
  const companyId = sub.metadata?.companyId;
  const company = companyId ? await companyById(companyId) : null;
  if (!company) return;
  // Ein älteres, beendetes Abo darf ein neueres nicht abschalten.
  const on = ["active", "trialing", "past_due"].includes(sub.status);
  if (!on && company.billing?.subscriptionId && company.billing.subscriptionId !== sub.id) return;
  const tarif: TarifId = on ? (sub.metadata?.tarif === "ultra" ? "ultra" : "team") : "free";
  const ends = sub.cancel_at_period_end ? sub.items.data[0]?.current_period_end : null;
  await keep(company.id, {
    tarif,
    ...(company.tarif !== tarif ? { tarifSeit: new Date().toISOString() } : {}),
    ...(tarif === "ultra" ? { ultraJemals: true, ...(company.ultraRabattProzent || company.ultraJemals ? {} : { ultraRabattProzent: ultraRabattFuer(company) || undefined }) } : {}),
    billing: {
      customerId: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
      subscriptionId: sub.id,
      status: sub.status,
      seats: sub.items.data[0]?.quantity,
      interval: sub.items.data[0]?.price.recurring?.interval === "year" ? "year" : "month",
      endsAt: ends ? new Date(ends * 1000).toISOString() : undefined,
    },
  });
}

/** Kopfzahl nachziehen, wenn jemand dazukommt oder geht (auch vom Zeit-Job aufgerufen). */
export async function syncSeats(companyId: string): Promise<void> {
  if (!billingOn()) return;
  const company = await companyById(companyId);
  if (!company || !liveSub(company)) return;
  const quantity = await seatsOf(company);
  if (quantity === company.billing?.seats) return;
  const sub = await stripe().subscriptions.retrieve(company.billing!.subscriptionId!);
  await stripe().subscriptions.update(sub.id, { items: [{ id: sub.items.data[0].id, quantity }], proration_behavior: "create_prorations" });
  await keep(companyId, { billing: { ...company.billing, seats: quantity } });
}
