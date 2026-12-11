import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { levelFor, lifetimeOf, listLedger } from "@/lib/game";
import { currentUser } from "@/lib/session";

/**
 * Team-Rangliste (Gamification) — NUR wenn der Admin sie in den
 * Firmen-Einstellungen freigeschaltet hat (Standard: aus). Gezeigt
 * werden verdiente Coins + Level (Leistung, positiv gerahmt) —
 * niemals Salden oder Fehler.
 */
export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Konto nicht gefunden." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company || !company.leaderboardEnabled) {
    return NextResponse.json({ enabled: false, team: [] });
  }
  const members = await companyMembers(company.id);
  const owner = await findUser(company.ownerEmail);
  const all = [
    ...(owner ? [{ email: owner.email, name: owner.name }] : []),
    ...members.map((m) => ({ email: m.email, name: m.name })),
  ];
  const team = await Promise.all(
    all.map(async (p) => {
      const entries = await listLedger(company.id, p.email);
      const lifetime = lifetimeOf(entries);
      return { email: p.email, name: p.name, lifetime, level: levelFor(lifetime), me: p.email.toLowerCase() === me.email.toLowerCase() };
    }),
  );
  team.sort((a, b) => b.lifetime - a.lifetime);
  return NextResponse.json({ enabled: true, team });
}
