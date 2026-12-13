import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfOwner, saveCompanyLeaderboard , adminCompanyOf } from "@/lib/company";
import {
  awardCoins,
  balanceOf,
  getRewardSafe,
  levelFor,
  lifetimeOf,
  listLedger,
  listRedemptions,
  listRewards,
  redemptionPath,
  rewardPath,
  trophyDoc,
  type GameReward,
  type Redemption,
} from "@/lib/game";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, putJson } from "@/lib/store";

/**
 * Spiel-Verwaltung (nur Admin/Inhaber): Team-Fortschritt ansehen,
 * Prämien anlegen/ändern/deaktivieren/löschen, Einlösungen
 * bestätigen (als eingelöst markieren) oder ablehnen (Coins werden
 * automatisch zurückgebucht), Ranglisten-Sichtbarkeit schalten.
 */
async function adminContext() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me || me.role !== "lead") {
    return { error: NextResponse.json({ error: "Nur für Admins." }, { status: 403 }) };
  }
  const company = await adminCompanyOf(me);
  if (!company) return { error: NextResponse.json({ error: "Keine Firma gefunden." }, { status: 400 }) };
  return { me, company };
}

export async function GET() {
  const ctx = await adminContext();
  if ("error" in ctx) return ctx.error;
  const { company } = ctx;
  const members = await companyMembers(company.id);
  const team = await Promise.all(
    members.map(async (m) => {
      const [entries, doc] = await Promise.all([
        listLedger(company.id, m.email),
        trophyDoc(company.id, m.email),
      ]);
      const lifetime = lifetimeOf(entries);
      return {
        email: m.email,
        name: m.name,
        balance: balanceOf(entries),
        lifetime,
        level: levelFor(lifetime),
        trophies: doc.unlocked.length,
      };
    }),
  );
  team.sort((a, b) => b.lifetime - a.lifetime);
  const [rewards, redemptions] = await Promise.all([
    listRewards(company.id),
    listRedemptions(company.id),
  ]);
  return NextResponse.json({
    team,
    rewards,
    redemptions,
    leaderboardEnabled: Boolean(company.leaderboardEnabled),
  });
}

export async function POST(req: Request) {
  const ctx = await adminContext();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.action !== "string") {
    return NextResponse.json({ error: "Aktion fehlt." }, { status: 400 });
  }

  if (body.action === "leaderboard") {
    const updated = await saveCompanyLeaderboard(company, Boolean(body.enabled));
    return NextResponse.json({ leaderboardEnabled: Boolean(updated.leaderboardEnabled) });
  }

  if (body.action === "reward-create" || body.action === "reward-update") {
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 80) : "";
    const cost = Math.round(Number(body.cost));
    if (!title) return NextResponse.json({ error: "Bitte einen Namen für die Prämie angeben." }, { status: 400 });
    if (!Number.isFinite(cost) || cost < 1 || cost > 100000) {
      return NextResponse.json({ error: "Coin-Preis bitte zwischen 1 und 100.000 angeben." }, { status: 400 });
    }
    if (body.action === "reward-create") {
      const reward: GameReward = {
        id: randomUUID(),
        companyId: company.id,
        title,
        description: typeof body.description === "string" ? body.description.trim().slice(0, 200) || undefined : undefined,
        cost,
        active: body.active !== false,
        createdBy: me.email.toLowerCase(),
        createdAt: new Date().toISOString(),
      };
      await putJson(rewardPath(company.id, reward.id), reward);
      return NextResponse.json({ reward });
    }
    const existing = typeof body.id === "string" ? await getRewardSafe(company.id, body.id) : null;
    if (!existing) return NextResponse.json({ error: "Prämie nicht gefunden." }, { status: 404 });
    const updated: GameReward = {
      ...existing,
      title,
      description: typeof body.description === "string" ? body.description.trim().slice(0, 200) || undefined : existing.description,
      cost,
      active: typeof body.active === "boolean" ? body.active : existing.active,
    };
    await putJson(rewardPath(company.id, updated.id), updated);
    return NextResponse.json({ reward: updated });
  }

  if (body.action === "reward-delete") {
    const existing = typeof body.id === "string" ? await getRewardSafe(company.id, body.id) : null;
    if (!existing) return NextResponse.json({ error: "Prämie nicht gefunden." }, { status: 404 });
    await deleteJson(rewardPath(company.id, existing.id));
    return NextResponse.json({ ok: true });
  }

  if (body.action === "decide") {
    const id = typeof body.redemptionId === "string" ? body.redemptionId : "";
    const redemption = id ? await getJson<Redemption>(redemptionPath(company.id, id)) : null;
    if (!redemption) return NextResponse.json({ error: "Einlösung nicht gefunden." }, { status: 404 });
    if (redemption.status !== "angefragt") {
      return NextResponse.json({ error: "Diese Einlösung ist bereits entschieden." }, { status: 409 });
    }
    const decision = body.decision === "eingeloest" ? "eingeloest" : body.decision === "abgelehnt" ? "abgelehnt" : null;
    if (!decision) return NextResponse.json({ error: "Entscheidung fehlt." }, { status: 400 });
    const updated: Redemption = {
      ...redemption,
      status: decision,
      decidedAt: new Date().toISOString(),
      decidedBy: me.email.toLowerCase(),
    };
    await putJson(redemptionPath(company.id, updated.id), updated);
    if (decision === "abgelehnt") {
      // Rückbuchung — idempotent über die Einlösungs-ID.
      await awardCoins({
        companyId: company.id,
        userEmail: redemption.userEmail,
        kind: "praemie-rueck",
        coins: redemption.cost,
        reason: `Coins zurück: ${redemption.title}`,
        refId: `${redemption.id}:rueck`,
      });
    }
    return NextResponse.json({ redemption: updated });
  }

  return NextResponse.json({ error: "Unbekannte Aktion." }, { status: 400 });
}
