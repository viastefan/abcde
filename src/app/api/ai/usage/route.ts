import { NextResponse } from "next/server";
import { aiPlanOf } from "@/lib/ai/plan";
import { usageHistory, type UsageKind } from "@/lib/ai/usage";
import { findUser } from "@/lib/auth";
import { adminCompanyOf } from "@/lib/company";
import { currentUser } from "@/lib/session";

/**
 * KI-Nutzung der Firma (wie bei Festag und Claude): heute gegen das
 * Tageskontingent, 30 Tage als Verlauf, Tokens, Kosten und wofür die
 * KI gebraucht wurde. Nur Zahlen, nie Inhalte. Nur für die Leitung.
 */
export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await adminCompanyOf(me);
  if (!company) return NextResponse.json({ error: "Nur für die Leitung." }, { status: 403 });

  const plan = aiPlanOf(company);
  const hist = await usageHistory(company.id, 30);
  const today = hist[hist.length - 1]?.data || { count: 0 };
  const byKind: Partial<Record<UsageKind, number>> = {};
  let calls = 0, requests = 0, tokensIn = 0, tokensOut = 0, costMilli = 0;
  for (const { data } of hist) {
    requests += data.count || 0;
    calls += data.calls || 0;
    tokensIn += data.tokensIn || 0;
    tokensOut += data.tokensOut || 0;
    costMilli += data.costMilli || 0;
    for (const [k, v] of Object.entries(data.byKind || {})) byKind[k as UsageKind] = (byKind[k as UsageKind] || 0) + (v || 0);
  }
  // Rücksetzung: Mitternacht Berlin.
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit", hour12: false });
  const [hh, mm] = fmt.format(new Date()).split(":").map((x) => parseInt(x, 10) || 0);
  const resetInMin = Math.max(1, 24 * 60 - ((hh % 24) * 60 + mm));

  return NextResponse.json({
    tarif: plan.tarif,
    limit: plan.dailyLimit,
    today: { requests: today.count || 0, tokens: (today.tokensIn || 0) + (today.tokensOut || 0) },
    resetInMin,
    month: { requests, calls, tokensIn, tokensOut, costCent: Math.round(costMilli) / 100 },
    byKind,
    days: hist.map(({ day, data }) => ({ day, requests: data.count || 0, tokens: (data.tokensIn || 0) + (data.tokensOut || 0) })),
  });
}
