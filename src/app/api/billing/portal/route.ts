import { NextResponse } from "next/server";
import { appBaseUrl } from "@/lib/appurl";
import { findUser } from "@/lib/auth";
import { billingOn, portalUrl } from "@/lib/billing";
import { companyOfOwner } from "@/lib/company";
import { currentUser } from "@/lib/session";

/** Rechnungen und Zahlungsart: Link in den Stripe-Kundenbereich (nur Inhaber). */
export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(user.email);
  const company = me ? await companyOfOwner(me.email) : null;
  if (!company) return NextResponse.json({ error: "Nur der Inhaber sieht die Abrechnung." }, { status: 403 });
  const url = billingOn() ? await portalUrl(company, appBaseUrl()).catch(() => null) : null;
  return url ? NextResponse.json({ url }) : NextResponse.json({ error: "Es gibt noch keine Rechnungen." }, { status: 404 });
}
