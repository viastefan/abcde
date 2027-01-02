import { NextResponse } from "next/server";
import { isClientOf, ownSites } from "@/lib/client-gate";
import { companyOfUser, findMember } from "@/lib/company";
import { findUser } from "@/lib/auth";
import { marketSide } from "@/lib/demo-room";
import { cardOf, getPerson, listGigs } from "@/lib/market";
import { berlinDateStr } from "@/lib/planist";
import { currentUser } from "@/lib/session";
import { netMs } from "@/lib/types";
import { shiftsAt } from "@/lib/workdata";

/**
 * Profilkarte (Stefan, 17.12.2026): was die große Fotokarte einer Person zeigt. Nur für Leute
 * derselben Firma. Kennzahlen des laufenden Monats; die Telefonnummer sieht die Leitung, und
 * alle sehen die der Leitung. Wer sich auf dem Marktplatz eine Karte angelegt hat (Einstellungen, „Meine Karte"),
 * zeigt hier auch seinen Satz und seine Bewertung. Anschrift, Notfall-Kontakt und Lohn gibt diese Route nie heraus.
 *
 * Arbeitszahlen anderer (Stunden im Monat, Schichten, gerade im Einsatz, dabei seit) sieht nur, wer die Firma führt
 * (Stefan, 02.01.2027: was andere im Team arbeiten, geht eine Kraft nichts an). Für alle anderen stehen dort Nullen und
 * `stats: false`; die eigene Karte bleibt vollständig. Siehe docs/rollen-und-ansichten.md.
 */
export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  const company = me ? await companyOfUser(me) : null;
  if (!me || !company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 404 });
  const email = (new URL(req.url).searchParams.get("email") || me.email).toLowerCase();
  const self = email === me.email.toLowerCase();
  // Auftraggeber: die eigene Karte und die der Inhaberin (Kontakt), nie Kolleginnen und keine Arbeitszahlen.
  const client = isClientOf(me, company);
  if (client && !self && email !== company.ownerEmail.toLowerCase()) return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
  // Die Inhaberin steht nicht in der Mitgliederliste, gehört aber dazu.
  const person = self ? me : email === company.ownerEmail.toLowerCase() ? await findUser(email) : await findMember(email, company.id);
  if (!person) return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });

  const roleOf = (u: { email: string; memberRole?: string }) => (u.email.toLowerCase() === company.ownerEmail.toLowerCase() ? "owner" : u.memberRole === "admin" ? "admin" : "worker");
  const role = roleOf(person);
  const viewerLeads = roleOf(me) !== "worker";
  const month = berlinDateStr(new Date()).slice(0, 7);
  // Zahlen zur Arbeit: die eigenen immer, die anderer nur für die Leitung.
  const stats = self || viewerLeads;
  const shifts = !stats ? [] : (await shiftsAt(company.id, person.email)).filter((s) => berlinDateStr(s.startAt).startsWith(month));
  const done = shifts.filter((s) => s.endAt);
  // Die persönliche Karte vom Marktplatz: Satz über sich, Ort und Bewertungen. Alle in der Firma sehen sie.
  const own = await getPerson(person.email.toLowerCase()).catch(() => null);
  const market = own ? cardOf(own, await listGigs(marketSide(company.ownerEmail, Boolean(session.demo || company.demo))).catch(() => [])) : null;
  return NextResponse.json({
    card: {
      email: person.email,
      name: person.name,
      avatarUrl: person.avatarUrl || null,
      // Gestalteter Avatar: seine Hintergrundfarbe. Dann steht das Gesicht oben frei und liegt nicht unter dem Namen.
      tone: (person.avatarDrawn && person.avatarMake?.background) || null,
      role,
      // Eigenes Feld, damit ältere Apps bei `role` weiter nur owner/admin/worker sehen.
      client: isClientOf(person, company),
      cardLook: person.cardLook || null,
      company: company.name,
      since: stats ? person.startDate || person.createdAt || null : null,
      stats,
      monthMinutes: Math.round(done.reduce((sum, s) => sum + netMs(s), 0) / 60000),
      shifts: shifts.length,
      sites: isClientOf(person, company)
        ? ownSites(person, company.sites).length
        : new Set(shifts.map((s) => (s.label || "").trim().toLowerCase()).filter(Boolean)).size,
      working: shifts.some((s) => !s.endAt),
      about: person.about || market?.about || null,
      city: market?.city || null,
      stars: market?.ratings ? market.stars ?? null : null,
      ratings: market?.ratings || 0,
      jobs: market?.jobs || 0,
      hasCard: Boolean(own),
      phone: viewerLeads || role !== "worker" || self ? person.phone || null : null,
      self,
    },
  });
}
