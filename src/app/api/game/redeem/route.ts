import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import {
  balanceOf,
  gameSettings,
  getRewardSafe,
  listLedger,
  listRedemptions,
  redemptionPath,
  reservedOf,
  type Redemption,
} from "@/lib/game";
import { notifyUser } from "@/lib/notify";
import { putJson } from "@/lib/store";
import { currentUser } from "@/lib/session";

/**
 * Prämie anfragen (13.12.2026): Es wird noch NICHTS abgebucht. Der
 * Server prüft, dass die freien Punkte (Saldo minus offene Anfragen)
 * reichen, und legt die Anfrage an. Erst wenn der Admin bestätigt,
 * werden die Punkte gebucht und die Prämie ist „aktiv".
 */
export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Keine Firma zugeordnet." }, { status: 400 });
  const settings = await gameSettings(company.id);
  if (!settings.enabled) return NextResponse.json({ error: "Belohnungen sind in deiner Firma ausgeschaltet." }, { status: 409 });

  const body = (await req.json().catch(() => null)) as { rewardId?: string } | null;
  const reward = body?.rewardId ? await getRewardSafe(company.id, body.rewardId) : null;
  if (!reward || !reward.active) {
    return NextResponse.json({ error: "Diese Prämie gibt es nicht (mehr)." }, { status: 404 });
  }
  const [entries, redemptions] = await Promise.all([listLedger(company.id, me.email), listRedemptions(company.id)]);
  if (redemptions.some((r) => r.userEmail === me.email.toLowerCase() && r.rewardId === reward.id && r.status === "angefragt")) {
    return NextResponse.json({ error: "Diese Prämie hast du schon angefragt." }, { status: 409 });
  }
  const free = balanceOf(entries) - reservedOf(redemptions, entries, me.email);
  if (free < reward.cost) {
    return NextResponse.json({ error: `Noch ${reward.cost - free} Punkte bis zu dieser Prämie.` }, { status: 400 });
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
  if (company.ownerEmail !== me.email.toLowerCase()) {
    await notifyUser({
      userEmail: company.ownerEmail,
      companyId: company.id,
      kind: "game.reward",
      title: "Prämie angefragt",
      body: `${me.name} möchte „${reward.title}" (${reward.cost} Punkte).`,
    }).catch(() => undefined);
  }
  return NextResponse.json({ redemption, available: free - reward.cost });
}
