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
  abrechenbareMitarbeiter, GARANTIE_EUR, GARANTIE_MONATE, einstieg, inklusive, JAHR_BEZAHLTE_MONATE, monatspreis, proKopf, STAFFEL_AB, TARIFE, TEAM_STAFFEL_EUR,
  ULTRA_STAFFEL_EUR, NEUSTART, neustartFuer, ultraRabattFuer, type TarifId,
} from "./tarif";
import type { Company, StoredUser } from "./types";
import { findUser, saveUser } from "./auth";

export type Paid = Exclude<TarifId, "free">;
export type Interval = "month" | "year";

let client: Stripe | null = null;
export const billingOn = () => Boolean(process.env.STRIPE_SECRET_KEY?.trim());
export function stripe(): Stripe {
  if (!client) client = new Stripe(process.env.STRIPE_SECRET_KEY!.trim(), { timeout: 20_000, maxNetworkRetries: 2 });
  return client;
}

const cents = (eur: number) => Math.round(eur * 100);

/** Stufen so, dass Stripe auf den Cent dasselbe rechnet wie monatspreis(). */
export function tiersOf(tarif: Paid, interval: Interval): Stripe.PriceCreateParams.Tier[] {
  const k = interval === "year" ? JAHR_BEZAHLTE_MONATE : 1;
  const full = cents(proKopf(tarif) ?? 0);
  const less = cents(tarif === "ultra" ? ULTRA_STAFFEL_EUR : TEAM_STAFFEL_EUR);
  const covered = inklusive(tarif);
  const tiers: Stripe.PriceCreateParams.Tier[] = [{ up_to: covered, flat_amount: cents(einstieg(tarif)) * k, unit_amount: 0 }];
  // Die erste Person über dem Einstiegspreis zahlt nur die Differenz.
  tiers.push({ up_to: covered + 1, unit_amount: cents(monatspreis(tarif, covered + 1) - einstieg(tarif)) * k });
  if (covered + 1 < STAFFEL_AB - 1) tiers.push({ up_to: STAFFEL_AB - 1, unit_amount: full * k });
  tiers.push({ up_to: "inf", unit_amount: less * k });
  return tiers;
}

async function priceFor(tarif: Paid, interval: Interval): Promise<string> {
  const tiers = tiersOf(tarif, interval);
  const key = `schifta_${tarif}_${interval}_${tiers.map((t) => `${t.up_to}-${t.flat_amount ?? 0}-${t.unit_amount ?? 0}`).join("_")}`;
  const found = await stripe().prices.list({ lookup_keys: [key], active: true, limit: 1 });
  if (found.data[0]) return found.data[0].id;
  const id = `schifta_${tarif}`;
  const product = await stripe().products.retrieve(id).catch(() => null);
  if (!product) await stripe().products.create({ id, name: `Stundello ${TARIFE[tarif].name}`, unit_label: "Mitarbeiter", metadata: { app: "schifta" } });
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

/**
 * Neustarter-Code für die Kasse: ein Gutschein nur für das Ultra-Produkt (die Garantie bleibt voll),
 * einlösbar bis zum Stichtag. Wird beim ersten Ultra-Checkout einmal angelegt; scheitert das, läuft die
 * Kasse ohne Code-Feld weiter, statt den Kauf zu blockieren.
 */
async function ensureNeustart(): Promise<boolean> {
  try {
    const have = await stripe().promotionCodes.list({ code: NEUSTART.code, limit: 1 });
    if (have.data[0]) return have.data[0].active;
    const bis = Math.floor(new Date(`${NEUSTART.bis}T23:59:59+01:00`).getTime() / 1000);
    const id = `schifta-neustart-${NEUSTART.prozent}`;
    const coupon = await stripe().coupons.retrieve(id).catch(() => null);
    if (!coupon) await stripe().coupons.create({ id, percent_off: NEUSTART.prozent, duration: "forever", name: `Neustarter-Rabatt −${NEUSTART.prozent} %`, applies_to: { products: ["schifta_ultra"] }, redeem_by: bis });
    await stripe().promotionCodes.create({ promotion: { type: "coupon", coupon: id }, code: NEUSTART.code, expires_at: bis }, { idempotencyKey: `promo-${id}` });
    return true;
  } catch (e) {
    console.error("Neustarter-Code ließ sich nicht anlegen", e);
    return false;
  }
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
export async function bookPlan(company: Company, tarif: Paid, interval: Interval, email: string, origin: string, garantie = false): Promise<{ url?: string; changed?: boolean }> {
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
  // Ohne festen Rabatt: bis zum Stichtag das Code-Feld zeigen (ein fester Rabatt und ein Code schließen sich bei Stripe aus).
  const code = !rabatt && tarif === "ultra" && neustartFuer(company) > 0 ? await ensureNeustart() : false;
  const auto = process.env.STRIPE_TAX === "auto";
  const rate = process.env.STRIPE_TAX_RATE?.trim();
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    customer_update: { name: "auto", address: "auto" },
    // Die Einrichtung kostet nichts. Die Wunsch-Garantie kommt nur dazu, wenn sie angekreuzt wurde.
    line_items: [{ price, quantity }, ...(garantie ? [garantiePosten()] : [])],
    metadata: { companyId: company.id, ...(garantie ? { garantie: "1" } : {}) },
    ...(rabatt ? { discounts: [{ coupon: await couponFor(rabatt) }] } : code ? { allow_promotion_codes: true } : {}),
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

const garantiePosten = () => ({
  quantity: 1,
  price_data: { currency: "eur", unit_amount: cents(GARANTIE_EUR), tax_behavior: "exclusive" as const, product_data: { name: `Stundello Wunsch-Garantie, ${GARANTIE_MONATE} Monate, einmalig` } },
});

/** Wunsch-Garantie später dazubuchen: eine einzelne Zahlung mit Rechnung, das Abo bleibt, wie es ist. */
export async function bookGarantie(company: Company, email: string, origin: string): Promise<string | undefined> {
  const auto = process.env.STRIPE_TAX === "auto";
  const rate = process.env.STRIPE_TAX_RATE?.trim();
  const customer = company.billing?.customerId;
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    ...(customer ? { customer, customer_update: { name: "auto" as const, address: "auto" as const } } : { customer_email: email, customer_creation: "always" as const }),
    line_items: [{ ...garantiePosten(), ...(!auto && rate ? { tax_rates: [rate] } : {}) }],
    metadata: { companyId: company.id, garantie: "1" },
    invoice_creation: { enabled: true },
    billing_address_collection: "required",
    tax_id_collection: { enabled: true },
    ...(auto ? { automatic_tax: { enabled: true } } : {}),
    client_reference_id: company.id,
    locale: "auto",
    success_url: `${origin}/app?garantie=gebucht`,
    cancel_url: `${origin}/app?garantie=abgebrochen`,
  });
  return session.url || undefined;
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

/* ── Eigenes Plus einer einzelnen Person (gilt nur für sie) ── */

const ownLive = (u: StoredUser) => Boolean(u.eigenesAbo?.subscriptionId && ["active", "trialing", "past_due"].includes(u.eigenesAbo.status || ""));

export async function bookOwnPlan(user: StoredUser, origin: string): Promise<string | undefined> {
  if (ownLive(user)) {
    await applySubscription(await stripe().subscriptions.update(user.eigenesAbo!.subscriptionId!, { cancel_at_period_end: false }));
    return undefined;
  }
  const auto = process.env.STRIPE_TAX === "auto";
  const rate = process.env.STRIPE_TAX_RATE?.trim();
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    ...(user.eigenesAbo?.customerId ? { customer: user.eigenesAbo.customerId, customer_update: { name: "auto" as const, address: "auto" as const } } : { customer_email: user.email }),
    line_items: [{ quantity: 1, price_data: { currency: "eur", unit_amount: cents(proKopf("team") ?? 0), recurring: { interval: "month" }, tax_behavior: "exclusive", product_data: { name: "Stundello Plus, nur für dich" } } }],
    billing_address_collection: "required",
    ...(auto ? { automatic_tax: { enabled: true } } : {}),
    subscription_data: { metadata: { person: user.email.toLowerCase() }, ...(!auto && rate ? { default_tax_rates: [rate] } : {}) },
    locale: "auto",
    success_url: `${origin}/app?tarif=gebucht`,
    cancel_url: `${origin}/app?tarif=abgebrochen`,
  });
  return session.url || undefined;
}

export async function cancelOwnPlan(user: StoredUser): Promise<boolean> {
  if (!ownLive(user)) return false;
  await applySubscription(await stripe().subscriptions.update(user.eigenesAbo!.subscriptionId!, { cancel_at_period_end: true }));
  return true;
}

async function applyOwn(email: string, sub: Stripe.Subscription): Promise<void> {
  const user = await findUser(email);
  if (!user) return;
  const on = ["active", "trialing", "past_due"].includes(sub.status);
  if (!on && user.eigenesAbo?.subscriptionId && user.eigenesAbo.subscriptionId !== sub.id) return;
  const ends = sub.cancel_at_period_end ? sub.items.data[0]?.current_period_end : null;
  await saveUser({
    ...user,
    eigenerTarif: on ? "team" : undefined,
    eigenesAbo: { customerId: typeof sub.customer === "string" ? sub.customer : sub.customer.id, subscriptionId: sub.id, status: sub.status, endsAt: ends ? new Date(ends * 1000).toISOString() : undefined },
  });
}

/** Stand eines Abos an der Firma festhalten: die eine Stelle, die freischaltet. */
/** Prozent-Rabatt, der auf dem Abo liegt (an der Kasse eingelöster Code). 0, wenn keiner oder nicht lesbar. */
async function percentOff(sub: Stripe.Subscription): Promise<number> {
  try {
    const full = await stripe().subscriptions.retrieve(sub.id, { expand: ["discounts.source.coupon"] });
    for (const d of full.discounts || []) {
      const c = typeof d === "string" ? null : (d as unknown as { source?: { coupon?: { percent_off?: number | null } | string | null }; coupon?: { percent_off?: number | null } | null });
      const coupon = c?.source?.coupon && typeof c.source.coupon !== "string" ? c.source.coupon : c?.coupon;
      if (coupon?.percent_off) return coupon.percent_off;
    }
  } catch { /* dann ohne */ }
  return 0;
}

export async function applySubscription(sub: Stripe.Subscription): Promise<void> {
  if (sub.metadata?.person) return applyOwn(sub.metadata.person, sub);
  const companyId = sub.metadata?.companyId;
  const company = companyId ? await companyById(companyId) : null;
  if (!company) return;
  // Ein älteres, beendetes Abo darf ein neueres nicht abschalten.
  const on = ["active", "trialing", "past_due"].includes(sub.status);
  if (!on && company.billing?.subscriptionId && company.billing.subscriptionId !== sub.id) return;
  const tarif: TarifId = on ? (sub.metadata?.tarif === "ultra" ? "ultra" : "team") : "free";
  const ends = sub.cancel_at_period_end ? sub.items.data[0]?.current_period_end : null;
  const eingeloest = tarif === "ultra" && !company.ultraRabattProzent ? await percentOff(sub) : 0;
  await keep(company.id, {
    tarif,
    ...(company.tarif !== tarif ? { tarifSeit: new Date().toISOString() } : {}),
    ...(tarif === "ultra" ? { ultraJemals: true, ...(eingeloest ? { ultraRabattProzent: eingeloest } : company.ultraRabattProzent || company.ultraJemals ? {} : { ultraRabattProzent: ultraRabattFuer(company) || undefined }) } : {}),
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
