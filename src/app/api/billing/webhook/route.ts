import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { applySubscription, billingOn, firstPaymentFailed, stripe } from "@/lib/billing";
import { companyById } from "@/lib/company";
import { garantieStarten } from "@/lib/garantie";
import { notifyUser } from "@/lib/notify";

/**
 * Meldungen von Stripe. Nur mit gültiger Unterschrift; der Stand des Abos wird
 * immer frisch geholt, deshalb ist die Reihenfolge der Meldungen egal.
 */
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!billingOn() || !secret) return NextResponse.json({ error: "Abrechnung ist nicht eingerichtet." }, { status: 503 });
  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(await req.text(), req.headers.get("stripe-signature") || "", secret);
  } catch {
    return NextResponse.json({ error: "Unterschrift ungültig." }, { status: 400 });
  }
  const take = async (id: string | { id: string } | null | undefined) => {
    if (id) await applySubscription(await stripe().subscriptions.retrieve(typeof id === "string" ? id : id.id));
  };
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const kasse = event.data.object;
      await take(kasse.subscription);
      // Die Wunsch-Garantie gilt erst, wenn das Geld wirklich da ist (bei Lastschrift kommt das später nach).
      if (kasse.metadata?.garantie === "1" && kasse.metadata.companyId && kasse.payment_status === "paid") await garantieStarten(kasse.metadata.companyId, kasse.id);
      break;
    }
    case "checkout.session.async_payment_failed": {
      const id = event.data.object.subscription;
      const company = id ? await firstPaymentFailed(typeof id === "string" ? id : id.id) : null;
      if (company)
        await notifyUser({ userEmail: company.ownerEmail, companyId: company.id, kind: "report", title: "Die Lastschrift hat nicht geklappt", body: "Deine Bank hat die erste Zahlung nicht ausgeführt. Der Tarif ist deshalb wieder aus, berechnet wird nichts. Du kannst unter Einstellungen, Tarif neu buchen.", mail: true }).catch(() => undefined);
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await take(event.data.object.id);
      break;
    case "invoice.payment_failed": {
      // Die erste Zahlung klärt die Kasse selbst: abgelehnte Karte dort, geplatzte Lastschrift oben.
      if (event.data.object.billing_reason === "subscription_create") break;
      const sub = event.data.object.parent?.subscription_details?.subscription;
      await take(sub);
      const companyId = event.data.object.parent?.subscription_details?.metadata?.companyId;
      const company = companyId ? await companyById(companyId) : null;
      if (company)
        await notifyUser({ userEmail: company.ownerEmail, companyId: company.id, kind: "report", title: "Zahlung hat nicht geklappt", body: "Bitte prüfe die Zahlungsart unter Einstellungen, Tarif. Bis dahin läuft alles weiter.", mail: true }).catch(() => undefined);
      break;
    }
  }
  return NextResponse.json({ received: true });
}
