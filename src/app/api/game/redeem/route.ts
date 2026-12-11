import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import {
  awardCoins,
  balanceOf,
  getRewardSafe,
  listLedger,
  redemptionPath,
  type Redemption,
} from "@/lib/game";
import { getJson, putJson } from "@/lib/store";
import { currentUser } from "@/lib/session";

/**
 * Prämie einlösen (Mitarbeiter): Saldo serverseitig prüfen, Coins
 * als Buchung abziehen (idempotent über die Einlösungs-ID) und die
 * Einlösung als „angefragt" anlegen — der Admin bestätigt sie in
 * seiner Spiel-Ansicht (oder lehnt ab → automatische Rückbuchung).
 */
export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Konto nicht gefunden." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Keine Firma zugeordnet." }, { status: 400 });

  const body = (await req.json().catch(() => null)) as { rewardId?: string } | null;
  const reward = body?.rewardId ? await getRewardSafe(company.id, body.rewardId) : null;
  if (!reward || !reward.active) {
    return NextResponse.json({ error: "Diese Prämie gibt es nicht (mehr)." }, { status: 404 });
  }
  const entries = await listLedger(company.id, me.email);
  const balance = balanceOf(entries);
  if (balance < reward.cost) {
    return NextResponse.json(
      { error: `Noch ${reward.cost - balance} Coins bis zu dieser Prämie — du schaffst das!` },
      { status: 400 },
    );
  }
  const redemption: Redemption = {
    id: randomUUID(),
    companyId: company.id,
    rewardId: reward.id,
    title: reward.title,
    cost: reward.cost,
    userEmail: me.email.toLowerCase(),
    userName: me.name,
    status: "angefragt",
    createdAt: new Date().toISOString(),
  };
  await putJson(redemptionPath(company.id, redemption.id), redemption);
  const feedback = await awardCoins({
    companyId: company.id,
    userEmail: me.email,
    kind: "praemie",
    coins: -reward.cost,
    reason: `Prämie eingelöst: ${reward.title}`,
    refId: redemption.id,
  });
  const check = await getJson<Redemption>(redemptionPath(company.id, redemption.id));
  return NextResponse.json({ redemption: check || redemption, balance: feedback.balance });
}
