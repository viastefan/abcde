import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import {
  balanceOf,
  levelFor,
  lifetimeOf,
  listLedger,
  listRedemptions,
  listRewards,
  pathStations,
  trophyDoc,
  TROPHIES,
} from "@/lib/game";
import { currentUser } from "@/lib/session";

/**
 * Eigener Spiel-Stand (Gamification): Coins-Konto (Saldo + letzte
 * Buchungen), Level + Fortschritt, Meilenstein-Strecke, Pokale,
 * einlösbare Prämien und eigene Einlösungen.
 */
export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Konto nicht gefunden." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) {
    return NextResponse.json({
      balance: 0,
      lifetime: 0,
      level: levelFor(0),
      ledger: [],
      trophies: TROPHIES.map((t) => ({ id: t.id, title: t.title, hint: t.hint, glyph: t.glyph, unlocked: false, at: null })),
      stations: pathStations(0, new Set()),
      rewards: [],
      redemptions: [],
    });
  }
  const [entries, doc, rewards, redemptions] = await Promise.all([
    listLedger(company.id, me.email),
    trophyDoc(company.id, me.email),
    listRewards(company.id),
    listRedemptions(company.id),
  ]);
  const unlockedAt = new Map(doc.unlocked.map((u) => [u.id, u.at]));
  const lifetime = lifetimeOf(entries);
  return NextResponse.json({
    balance: balanceOf(entries),
    lifetime,
    level: levelFor(lifetime),
    ledger: entries.slice(0, 40),
    trophies: TROPHIES.map((t) => ({
      id: t.id,
      title: t.title,
      hint: t.hint,
      glyph: t.glyph,
      unlocked: unlockedAt.has(t.id),
      at: unlockedAt.get(t.id) || null,
    })),
    stations: pathStations(lifetime, new Set(unlockedAt.keys())),
    rewards: rewards.filter((r) => r.active),
    redemptions: redemptions.filter((r) => r.userEmail === me.email.toLowerCase()),
  });
}
