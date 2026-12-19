import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { listBonuses } from "@/lib/game";
import {
  balanceOf,
  EVENT_KINDS,
  gameSettings,
  KIND_LABEL,
  levelFor,
  lifetimeOf,
  listLedger,
  listRedemptions,
  listRewards,
  pathStations,
  reservedOf,
  trophyDoc,
  TROPHIES,
  verifyLedger,
} from "@/lib/game";
import { currentUser } from "@/lib/session";

/**
 * Eigener Stand im Belohnungs-System: Punkte (Saldo, verdient,
 * reserviert), Level nach den Stufen der Firma, Meilensteine, Konto mit
 * Prüfsummen-Status, Prämien und eigene Einlösungen. Nur die eigenen
 * Daten — nie die anderer (kein Vergleich).
 */
export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  const settings = await gameSettings(company?.id || "-");
  const rules = EVENT_KINDS.filter((k) => settings.points[k] > 0).map((k) => ({ kind: k, label: KIND_LABEL[k], points: settings.points[k] }));
  if (!company) {
    return NextResponse.json({
      enabled: settings.enabled,
      balance: 0,
      available: 0,
      lifetime: 0,
      level: levelFor(0, settings.levels),
      ledger: [],
      chain: { ok: true, checked: 0, legacy: 0, broken: 0 },
      trophies: TROPHIES.map((t) => ({ id: t.id, title: t.title, hint: t.hint, glyph: t.glyph, unlocked: false, at: null })),
      stations: pathStations(0, settings.levels),
      rules,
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
  const balance = balanceOf(entries);
  const mine = redemptions.filter((r) => r.userEmail === me.email.toLowerCase());
  return NextResponse.json({
    enabled: settings.enabled,
    balance,
    available: balance - reservedOf(redemptions, entries, me.email),
    lifetime,
    level: levelFor(lifetime, settings.levels),
    ledger: entries.slice(0, 40).map((e) => ({ id: e.id, kind: e.kind, coins: e.coins, reason: e.reason, at: e.at })),
    chain: verifyLedger(entries),
    trophies: TROPHIES.map((t) => ({
      id: t.id,
      title: t.title,
      hint: t.hint,
      glyph: t.glyph,
      unlocked: unlockedAt.has(t.id),
      at: unlockedAt.get(t.id) || null,
    })),
    stations: pathStations(lifetime, settings.levels),
    rules,
    rewards: settings.enabled ? rewards.filter((r) => r.active) : [],
    redemptions: mine,
    bonuses: (await listBonuses(company.id)).filter((b) => b.userEmail === me.email.toLowerCase()).slice(0, 12),
  });
}
