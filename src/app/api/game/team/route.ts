import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser } from "@/lib/company";
import { gameSettings, trophyDoc, TROPHIES } from "@/lib/game";
import { notifyUser } from "@/lib/notify";
import { rateLimitOk } from "@/lib/ratelimit";
import { currentUser } from "@/lib/session";

/**
 * Team-Momente und „Sag Danke" (13.12.2026) — ersetzt die Rangliste.
 * GET: Kolleginnen und Kollegen der eigenen Firma, alphabetisch, mit
 * ihrem jüngsten Meilenstein der letzten 30 Tage. Keine Punkte, keine
 * Level, keine Reihenfolge nach Leistung — nichts zum Vergleichen.
 * POST {email}: ein Danke an jemanden aus derselben Firma (nicht an
 * sich selbst), als Benachrichtigung. Bringt keine Punkte.
 */
async function ctx() {
  const session = await currentUser();
  if (!session) return { error: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  const company = me ? await companyOfUser(me) : null;
  if (!me || !company) return { error: NextResponse.json({ error: "Keine Firma zugeordnet." }, { status: 400 }) };
  if ((me.memberRole || "worker") === "client" && me.email.toLowerCase() !== company.ownerEmail) {
    return { error: NextResponse.json({ error: "Nur fürs Team." }, { status: 403 }) };
  }
  const members = (await companyMembers(company.id)).filter((m) => (m.memberRole || "worker") !== "client");
  const owner = await findUser(company.ownerEmail);
  const people = [...(owner ? [owner] : []), ...members].filter(
    (p, i, all) => all.findIndex((q) => q.email.toLowerCase() === p.email.toLowerCase()) === i,
  );
  return { me, company, people };
}

export async function GET() {
  const c = await ctx();
  if ("error" in c) return c.error;
  const settings = await gameSettings(c.company.id);
  const since = Date.now() - 30 * 86400_000;
  const team = await Promise.all(
    c.people
      .filter((p) => p.email.toLowerCase() !== c.me.email.toLowerCase())
      .map(async (p) => {
        const doc = await trophyDoc(c.company.id, p.email);
        const recent = doc.unlocked.filter((u) => Date.parse(u.at) >= since).sort((a, b) => b.at.localeCompare(a.at))[0];
        return {
          email: p.email.toLowerCase(),
          name: p.name,
          moment: recent ? { title: TROPHIES.find((t) => t.id === recent.id)?.title || "", at: recent.at } : null,
        };
      }),
  );
  team.sort((a, b) => a.name.localeCompare(b.name, "de"));
  return NextResponse.json({ enabled: settings.enabled, team });
}

export async function POST(req: Request) {
  const c = await ctx();
  if ("error" in c) return c.error;
  const body = (await req.json().catch(() => ({}))) as { email?: string };
  const email = String(body.email || "").trim().toLowerCase();
  const to = c.people.find((p) => p.email.toLowerCase() === email);
  if (!to) return NextResponse.json({ error: "Die Person gehört nicht zu deinem Team." }, { status: 404 });
  if (email === c.me.email.toLowerCase()) return NextResponse.json({ error: "Dir selbst kannst du nicht danken." }, { status: 400 });
  if (!(await rateLimitOk(`thanks:${c.me.email.toLowerCase()}:${email}`, 3, 86400_000))) {
    return NextResponse.json({ error: "Heute hast du schon gedankt — morgen wieder." }, { status: 429 });
  }
  await notifyUser({
    userEmail: email,
    companyId: c.company.id,
    kind: "game.reward",
    title: `${c.me.name.split(" ")[0]} sagt Danke`,
    body: `${c.me.name} hat dir gedankt.`,
  });
  return NextResponse.json({ ok: true });
}
