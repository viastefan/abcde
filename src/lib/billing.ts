/**
 * Abrechnung über Stripe (Stefan, 15.12.2026). Plus und Ultra bucht immer die Firma
 * (lib/tarif.ts), einzelne Mitarbeitende buchen nichts. Ohne Stripe-Schlüssel gibt es
 * keinen bezahlten Tarif (28.12.2026, vorher wurde er kostenlos freigeschaltet).
 *
 * Preise kommen allein aus lib/tarif.ts. Passend dazu wird der Stripe-Preis bei
 * Bedarf einmal angelegt und über seinen `lookup_key` wiedergefunden; ändert sich
 * ein Betrag in tarif.ts, entsteht ein neuer Preis und laufende Abos behalten
 * ihren alten. Abgerechnet wird je aktiver Kraft (`quantity`), gestaffelt, mit
 * Mindestpreis, genau so wie `monatspreis()` rechnet.
 *
 * Umgebung: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET und für die Steuer genau eines:
 * STRIPE_TAX_RATE=txr_… (fester Satz), STRIPE_TAX=auto (Stripe Tax, kostet extra) oder
 * STRIPE_TAX=keine (Kleinunternehmer, §19 UStG). Einrichtung: docs/stripe.md.
 * SCHIFTA_TARIF_FREI: E-Mail-Adressen von Inhabern, mit Komma getrennt, die ohne Bezahlung
 * umschalten dürfen (eigene Firma, Testfirmen, Pilotkunden).
 */
import Stripe from "stripe";
import { companyById, companyMembers } from "./company";
import { updateJson } from "./store";
import {
  abrechenbareMitarbeiter, GARANTIE_EUR, GARANTIE_MONATE, einstieg, inklusive, JAHR_BEZAHLTE_MONATE, monatspreis, proKopf, STAFFEL_AB, TARIFE, TEAM_STAFFEL_EUR,
  ULTRA_STAFFEL_EUR, NEUSTART, neustartFuer, START_GUTSCHEIN, startRabattFuer, ultraRabattFuer, type TarifId,
} from "./tarif";
import type { Company } from "./types";

export type Paid = Exclude<TarifId, "free">;
export type Interval = "month" | "year";

let client: Stripe | null = null;
/** Umsatzsteuer: Stripe Tax, fester Satz oder bewusst keine. `klar` ist falsch, solange nichts entschieden ist. */
function steuer(): { auto: boolean; rate?: string; klar: boolean } {
  const art = process.env.STRIPE_TAX?.trim() || "";
  const auto = art === "auto";
  const rate = auto || art === "keine" ? undefined : process.env.STRIPE_TAX_RATE?.trim() || undefined;
  return { auto, rate, klar: auto || art === "keine" || Boolean(rate) };
}
/** Beide Schlüssel nötig (ohne Webhook würde bezahlt, aber nie freigeschaltet), dazu die Steuer. */
export const billingOn = () => Boolean(process.env.STRIPE_SECRET_KEY?.trim() && process.env.STRIPE_WEBHOOK_SECRET?.trim() && steuer().klar);
/** Darf diese Inhaberin den Tarif ohne Bezahlung umschalten? */
export const tarifFrei = (email: string) =>
  (process.env.SCHIFTA_TARIF_FREI || "").split(",").some((a) => a.trim() !== "" && a.trim().toLowerCase() === email.trim().toLowerCase());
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

async function productFor(tarif: Paid): Promise<string> {
  const id = `schifta_${tarif}`;
  const product = await stripe().products.retrieve(id).catch(() => null);
  if (!product) await stripe().products.create({ id, name: `Stundello ${TARIFE[tarif].name}`, unit_label: "Mitarbeiter", metadata: { app: "schifta" } });
  return id;
}

async function priceFor(tarif: Paid, interval: Interval): Promise<string> {
  const tiers = tiersOf(tarif, interval);
  const key = `schifta_${tarif}_${interval}_${tiers.map((t) => `${t.up_to}-${t.flat_amount ?? 0}-${t.unit_amount ?? 0}`).join("_")}`;
  const found = await stripe().prices.list({ lookup_keys: [key], active: true, limit: 1 });
  if (found.data[0]) return found.data[0].id;
  const id = await productFor(tarif);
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
const NEUSTART_COUPON = `schifta-neustart-${NEUSTART.prozent}`;
async function ensureNeustart(): Promise<boolean> {
  try {
    const have = await stripe().promotionCodes.list({ code: NEUSTART.code, limit: 1 });
    if (have.data[0]) return have.data[0].active;
    const bis = Math.floor(new Date(`${NEUSTART.bis}T23:59:59+01:00`).getTime() / 1000);
    const id = NEUSTART_COUPON;
    const coupon = await stripe().coupons.retrieve(id).catch(() => null);
    if (!coupon) await stripe().coupons.create({ id, percent_off: NEUSTART.prozent, duration: "forever", name: `Neustarter-Rabatt −${NEUSTART.prozent} %`, applies_to: { products: ["schifta_ultra"] }, redeem_by: bis });
    await stripe().promotionCodes.create({ promotion: { type: "coupon", coupon: id }, code: NEUSTART.code, expires_at: bis }, { idempotencyKey: `promo-${id}` });
    return true;
  } catch (e) {
    console.error("Neustarter-Code ließ sich nicht anlegen", e);
    return false;
  }
}

/**
 * Start-Gutschein (tarif.ts, START_GUTSCHEIN): 10 % auf die ersten 3 Monate. Gutschein und Code zum Eintippen werden beim ersten Bedarf einmal angelegt.
 * Er gilt nur für Plus und Ultra (die Garantie bleibt voll), der Code nur für die erste Zahlung einer Firma. Scheitert das Anlegen, läuft die Kasse ohne ihn weiter.
 */
const START_COUPON = `stundello-start-${START_GUTSCHEIN.prozent}-${START_GUTSCHEIN.monate}`;
async function ensureStart(): Promise<boolean> {
  try {
    if (!(await stripe().coupons.retrieve(START_COUPON).catch(() => null))) {
      const products = await Promise.all([productFor("team"), productFor("ultra")]);
      await stripe().coupons.create({ id: START_COUPON, percent_off: START_GUTSCHEIN.prozent, duration: "repeating", duration_in_months: START_GUTSCHEIN.monate, name: `Start-Gutschein −${START_GUTSCHEIN.prozent} %, ${START_GUTSCHEIN.monate} Monate`, applies_to: { products } });
    }
    const have = await stripe().promotionCodes.list({ code: START_GUTSCHEIN.code, limit: 1 });
    if (have.data[0]) return have.data[0].active;
    await stripe().promotionCodes.create({ promotion: { type: "coupon", coupon: START_COUPON }, code: START_GUTSCHEIN.code, restrictions: { first_time_transaction: true } }, { idempotencyKey: `promo-${START_COUPON}` });
    return true;
  } catch (e) {
    console.error("Start-Gutschein ließ sich nicht anlegen", e);
    return false;
  }
}

/**
 * Was an der Kasse abgezogen wird. Stripe kennt je Kasse nur eines: einen festen Rabatt oder das Feld für einen Code.
 * Ein gemerkter Start-Gutschein wird von selbst abgezogen. Für Ultra ist bis zum Stichtag der Neustarter-Rabatt mehr wert, dann bekommt die Firma diesen.
 * Ohne gemerkten Gutschein steht das Code-Feld da: monatlich für beide Codes, jährlich nur für den Neustarter-Code (die 10 % träfen sonst das ganze Jahr).
 */
async function abzug(company: Company, tarif: Paid, interval: Interval): Promise<{ discounts?: { coupon: string }[]; allow_promotion_codes?: true }> {
  const monat = interval === "month", fest = tarif === "ultra" && monat ? ultraRabattFuer(company) : 0;
  if (fest) return { discounts: [{ coupon: await couponFor(fest) }] };
  const start = monat && !company.billing?.subscriptionId && (await ensureStart()), neu = tarif === "ultra" && neustartFuer(company) > 0 && (await ensureNeustart());
  if (start && startRabattFuer(company)) return { discounts: [{ coupon: neu ? NEUSTART_COUPON : START_COUPON }] };
  return start || neu ? { allow_promotion_codes: true } : {};
}

export async function seatsOf(company: Company): Promise<number> {
  return Math.max(1, abrechenbareMitarbeiter(await companyMembers(company.id), company.id));
}

async function keep(companyId: string, patch: Partial<Company>): Promise<void> {
  await updateJson<Company>(`tmax/companies/${companyId}.json`, (cur) => (cur ? { ...cur, ...patch } : undefined));
}

/**
 * Eine Lastschrift ist erst nach Tagen gutgeschrieben, Stripe meldet das Abo aber gleich als aktiv. Wir schalten
 * dann schon frei, damit niemand tagelang wartet; platzt die erste Zahlung, endet das Abo sofort (firstPaymentFailed).
 */
const LIVE = ["active", "trialing", "past_due"];
export const liveSub = (company: Company) => Boolean(company.billing?.subscriptionId && LIVE.includes(company.billing.status || ""));

/**
 * Das laufende Abo der Firma, direkt bei Stripe nachgesehen. Auch dann, wenn die Meldung zu einer gerade
 * abgeschlossenen Zahlung noch unterwegs ist: sonst ergäbe ein zweiter Klick ein zweites Abo.
 */
async function currentSub(company: Company): Promise<Stripe.Subscription | null> {
  if (liveSub(company)) return stripe().subscriptions.retrieve(company.billing!.subscriptionId!);
  if (!company.billing?.customerId) return null;
  const subs = await stripe().subscriptions.list({ customer: company.billing.customerId, limit: 10 });
  return subs.data.find((s) => LIVE.includes(s.status) && s.metadata?.companyId === company.id) || null;
}

/** Gekündigt? Im Kundenbereich setzt Stripe je nach Abo `cancel_at` statt `cancel_at_period_end`. */
const endsAtOf = (sub: Stripe.Subscription): number | null => sub.cancel_at ?? (sub.cancel_at_period_end ? sub.items.data[0]?.current_period_end ?? null : null);
const weiterlaufen = (sub: Stripe.Subscription): Stripe.SubscriptionUpdateParams => (sub.cancel_at && !sub.cancel_at_period_end ? { cancel_at: "" } : { cancel_at_period_end: false });

/**
 * Tarif buchen. Läuft schon ein Abo, wird es umgestellt (anteilig verrechnet);
 * sonst geht es zur Stripe-Bezahlseite. Freigeschaltet wird erst per Webhook.
 */
export async function bookPlan(company: Company, tarif: Paid, interval: Interval, email: string, origin: string, garantie = false): Promise<{ url?: string; changed?: boolean }> {
  const [price, quantity] = await Promise.all([priceFor(tarif, interval), seatsOf(company)]);
  const sub = await currentSub(company);
  if (sub) {
    // Der Start-Gutschein gilt für drei Monate, nicht für ein ganzes Jahr: Beim Wechsel auf jährlich endet er.
    const startWeg = interval === "year" && (await rabattVon(sub)).start;
    const next = await stripe().subscriptions.update(sub.id, {
      items: [{ id: sub.items.data[0].id, price, quantity }],
      metadata: { companyId: company.id, tarif },
      ...weiterlaufen(sub),
      ...(startWeg ? { discounts: "" as const } : {}),
      // Der Unterschied wird gleich berechnet: im Jahresabo käme er sonst erst nach bis zu zwölf Monaten.
      proration_behavior: "always_invoice",
    });
    await applySubscription(next);
    return { changed: true };
  }
  let customer = company.billing?.customerId;
  if (!customer) {
    customer = (await stripe().customers.create({ name: company.name, email, metadata: { companyId: company.id } }, { idempotencyKey: `customer-${company.id}` })).id;
    await keep(company.id, { billing: { ...(company.billing || {}), customerId: customer } });
  }
  const rabatt = await abzug(company, tarif, interval);
  const { auto, rate } = steuer();
  const session = await stripe().checkout.sessions.create({
    mode: "subscription",
    customer,
    customer_update: { name: "auto", address: "auto" },
    // Die Einrichtung kostet nichts. Die Wunsch-Garantie kommt nur dazu, wenn sie angekreuzt wurde.
    line_items: [{ price, quantity }, ...(garantie ? [garantiePosten()] : [])],
    metadata: { companyId: company.id, ...(garantie ? { garantie: "1" } : {}) },
    ...rabatt,
    billing_address_collection: "required",
    tax_id_collection: { enabled: true },
    // AGB, Abschnitt 1: Stundello richtet sich an Betriebe, nicht an Verbraucher.
    custom_text: { submit: { message: "Stundello gibt es nur für Unternehmen. Du buchst für deine Firma, dein ganzes Team ist automatisch dabei." } },
    ...(auto ? { automatic_tax: { enabled: true } } : {}),
    subscription_data: { metadata: { companyId: company.id, tarif }, ...(rate ? { default_tax_rates: [rate] } : {}) },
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
  const { auto, rate } = steuer();
  const customer = company.billing?.customerId;
  const session = await stripe().checkout.sessions.create({
    mode: "payment",
    ...(customer ? { customer, customer_update: { name: "auto" as const, address: "auto" as const } } : { customer_email: email, customer_creation: "always" as const }),
    line_items: [{ ...garantiePosten(), ...(rate ? { tax_rates: [rate] } : {}) }],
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

/**
 * Was der Kundenbereich zeigt, legen wir selbst fest. Sonst müsste es im Stripe-Konto von Hand gespeichert werden,
 * vorher öffnet er sich gar nicht. Den Tarif wechselt man nur in Stundello.
 */
async function portalConfig(): Promise<string> {
  const have = (await stripe().billingPortal.configurations.list({ active: true, limit: 100 })).data.find((c) => c.metadata?.app === "stundello");
  if (have) return have.id;
  return (await stripe().billingPortal.configurations.create({
    metadata: { app: "stundello" },
    business_profile: { headline: "Rechnungen und Zahlungsart für Stundello" },
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      customer_update: { enabled: true, allowed_updates: ["name", "email", "address", "tax_id"] },
      subscription_cancel: { enabled: true, mode: "at_period_end" },
    },
  }, { idempotencyKey: "stundello-portal-1" })).id;
}

/** Rechnungen, Zahlungsart, kündigen: Stripe-Kundenbereich. */
export async function portalUrl(company: Company, origin: string): Promise<string | null> {
  if (!company.billing?.customerId) return null;
  return (await stripe().billingPortal.sessions.create({ customer: company.billing.customerId, configuration: await portalConfig(), return_url: `${origin}/app` })).url;
}

/** Zum Ende des bezahlten Zeitraums kündigen (oder das zurücknehmen); bis dahin bleibt der Tarif. */
export async function cancelPlan(company: Company, end = true): Promise<boolean> {
  if (!liveSub(company)) return false;
  const id = company.billing!.subscriptionId!;
  await applySubscription(await stripe().subscriptions.update(id, end ? { cancel_at_period_end: true } : weiterlaufen(await stripe().subscriptions.retrieve(id))));
  return true;
}

/** Rabatte auf dem Abo (an der Kasse abgezogen oder eingetippt): der dauerhafte in Prozent, und ob der Start-Gutschein dabei ist. */
async function rabattVon(sub: Stripe.Subscription): Promise<{ dauerhaft: number; start: boolean }> {
  const r = { dauerhaft: 0, start: false };
  try {
    const full = await stripe().subscriptions.retrieve(sub.id, { expand: ["discounts.source.coupon"] });
    for (const d of full.discounts || []) {
      type Gutschein = { id?: string; percent_off?: number | null; duration?: string };
      const c = typeof d === "string" ? null : (d as unknown as { source?: { coupon?: Gutschein | string | null }; coupon?: Gutschein | null });
      const coupon = c?.source?.coupon && typeof c.source.coupon !== "string" ? c.source.coupon : c?.coupon;
      if (coupon?.id === START_COUPON) r.start = true;
      else if (coupon?.percent_off && (coupon.duration ?? "forever") === "forever") r.dauerhaft = coupon.percent_off;
    }
  } catch { /* dann ohne */ }
  return r;
}

/**
 * Die allererste Zahlung (Lastschrift) ist geplatzt: Abo sofort beenden und die offene Rechnung schließen, damit
 * niemand ohne Zahlung weiterläuft. Danach bucht die Firma einfach neu. Ergibt die Firma, wenn etwas beendet wurde.
 */
export async function firstPaymentFailed(subscriptionId: string): Promise<Company | null> {
  const sub = await stripe().subscriptions.retrieve(subscriptionId);
  if (LIVE.includes(sub.status)) {
    const invoice = typeof sub.latest_invoice === "string" ? await stripe().invoices.retrieve(sub.latest_invoice) : sub.latest_invoice;
    // Inzwischen doch bezahlt (die Meldung kam verspätet): dann bleibt alles, wie es ist.
    if (invoice?.status === "paid") return null;
    if (invoice?.id && invoice.status === "open") await stripe().invoices.voidInvoice(invoice.id);
    await applySubscription(await stripe().subscriptions.cancel(sub.id, { prorate: false, invoice_now: false }));
  } else await applySubscription(sub);
  return sub.metadata?.companyId ? companyById(sub.metadata.companyId) : null;
}

/** Stand eines Abos an der Firma festhalten: die eine Stelle, die nach einer Zahlung freischaltet. */
export async function applySubscription(sub: Stripe.Subscription): Promise<void> {
  const companyId = sub.metadata?.companyId;
  const company = companyId ? await companyById(companyId) : null;
  if (!company) return;
  // Ein älteres, beendetes oder nie bezahltes Abo ändert nichts am Tarif.
  const on = LIVE.includes(sub.status);
  if (!on && company.billing?.subscriptionId !== sub.id) return;
  const tarif: TarifId = on ? (sub.metadata?.tarif === "ultra" ? "ultra" : "team") : "free";
  const ends = endsAtOf(sub);
  const erstmals = on && company.billing?.subscriptionId !== sub.id && !company.gutschein?.eingeloest;
  const rabatt = erstmals || (tarif === "ultra" && !company.ultraRabattProzent) ? await rabattVon(sub) : { dauerhaft: 0, start: false };
  const eingeloest = tarif === "ultra" && !company.ultraRabattProzent ? rabatt.dauerhaft : 0, jetzt = new Date().toISOString();
  await keep(company.id, {
    tarif,
    ...(company.tarif !== tarif ? { tarifSeit: new Date().toISOString() } : {}),
    // Läuft das Abo unbefristet weiter, gibt es keine offene Kündigung mehr.
    ...(on && !ends ? { cancelledAt: undefined, cancelEffectiveAt: undefined } : {}),
    ...(tarif === "ultra" ? { ultraJemals: true, ...(eingeloest ? { ultraRabattProzent: eingeloest } : company.ultraRabattProzent || company.ultraJemals ? {} : { ultraRabattProzent: ultraRabattFuer(company) || undefined }) } : {}),
    // Der Start-Gutschein ist verbraucht: Ab hier zieht ihn keine Kasse mehr ab.
    ...(erstmals && rabatt.start ? { gutschein: { code: START_GUTSCHEIN.code, seit: company.gutschein?.seit ?? jetzt, eingeloest: jetzt } } : {}),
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
  await stripe().subscriptions.update(sub.id, { items: [{ id: sub.items.data[0].id, quantity }], proration_behavior: company.billing!.interval === "year" ? "always_invoice" : "create_prorations" });
  await keep(companyId, { billing: { ...company.billing, seats: quantity } });
}

/** Gekündigt und die Frist ist um, aber kein Abo bei Stripe, das endet: dann hier zurück auf Free (Zeit-Job). */
export async function endExpired(company: Company, now = Date.now()): Promise<boolean> {
  const due = (c: Company) => Boolean(c.tarif && c.tarif !== "free" && c.cancelEffectiveAt && Date.parse(c.cancelEffectiveAt) <= now && !liveSub(c) && !c.demo);
  if (!due(company)) return false;
  let done = false;
  await updateJson<Company>(`tmax/companies/${company.id}.json`, (cur) => {
    done = Boolean(cur && due(cur));
    return done ? { ...cur!, tarif: "free", tarifSeit: new Date(now).toISOString() } : undefined;
  });
  return done;
}
