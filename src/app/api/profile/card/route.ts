import { NextResponse } from "next/server";
import { companyOfUser, findMember } from "@/lib/company";
import { findUser } from "@/lib/auth";
import { berlinDateStr } from "@/lib/planist";
import { currentUser } from "@/lib/session";
import { netMs } from "@/lib/types";
import { shiftsAt } from "@/lib/workdata";

/**
 * Profilkarte (Stefan, 17.12.2026): was die große Fotokarte einer Person zeigt. Nur für Leute
 * derselben Firma. Kennzahlen des laufenden Monats; die Telefonnummer sieht die Leitung, und
 * alle sehen die der Leitung. Anschrift, Notfall-Kontakt und Lohn gibt diese Route nie heraus.
 */
export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(session.email);
  const company = me ? await companyOfUser(me) : null;
  if (!me || !company) return NextResponse.json({ error: "Keine Firma." }, { status: 404 });
  const email = (new URL(req.url).searchParams.get("email") || me.email).toLowerCase();
  const self = email === me.email.toLowerCase();
  const person = self ? me : await findMember(email, company.id);
  if (!person) return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });

  const roleOf = (u: { email: string; memberRole?: string }) => (u.email.toLowerCase() === company.ownerEmail.toLowerCase() ? "owner" : u.memberRole === "admin" ? "admin" : "worker");
  const role = roleOf(person);
  const viewerLeads = roleOf(me) !== "worker";
  const month = berlinDateStr(new Date()).slice(0, 7);
  const shifts = (await shiftsAt(company.id, person.email)).filter((s) => berlinDateStr(s.startAt).startsWith(month));
  const done = shifts.filter((s) => s.endAt);
  return NextResponse.json({
    card: {
      email: person.email,
      name: person.name,
      avatarUrl: person.avatarUrl || null,
      role,
      company: company.name,
      since: person.startDate || person.createdAt || null,
      monthMinutes: Math.round(done.reduce((sum, s) => sum + netMs(s), 0) / 60000),
      shifts: shifts.length,
      sites: new Set(shifts.map((s) => (s.label || "").trim().toLowerCase()).filter(Boolean)).size,
      working: shifts.some((s) => !s.endAt),
      phone: viewerLeads || role !== "worker" || self ? person.phone || null : null,
      self,
    },
  });
}
