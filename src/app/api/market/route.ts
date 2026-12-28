import { after, NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser, saveUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers, companyOfUser } from "@/lib/company";
import { marketSide, sideOf } from "@/lib/demo-room";
import { distanceMeters } from "@/lib/geo";
import { bondOf, suggestNow, announce, cancelGig, decideGig, employersIds, inviteTo, linkCover, getGig, getPerson, getTeam, gigView, joinTeam, leaveGig, leaveTeam, listGigs, makeTeam, matchFor, MarketError, personView, postGig, rateGig, savePerson, stateOf, takeGig, teamView, txt, writeGig, type Gig, type Person } from "@/lib/market";
import type { GigKind, MarketData } from "@/lib/market-data";
import { BOND } from "@/lib/market-rules";
import { MARKET_ON } from "@/lib/market-switch";
import { dealPdf, getPass, passOk, passView, recordDeal, savePass } from "@/lib/market-pass";
import { findPeople, personKey, type Need } from "@/lib/market-people";
import { coverState } from "@/lib/autopilot";
import { ensureDemoMarket } from "@/lib/market-demo";
import { blockInMarket, marketBlocks, reportInMarket } from "@/lib/market-safety";
import { notifyUser } from "@/lib/notify";
import { nearestPlace, searchPlaces } from "@/lib/places";
import { rateLimitOk } from "@/lib/ratelimit";
import { currentUser } from "@/lib/session";
import { listJson } from "@/lib/store";
import { RADII } from "@/lib/market-data";
import type { ScheduleEntry } from "@/lib/types";

/**
 * Marktplatz: GET liefert alles für die Seite, POST {action} ändert genau eine
 * Sache und liefert danach denselben Stand. Wer was darf, entscheidet nur der
 * Server (Regeln in lib/market.ts).
 */
const bad = (error: string, status: number) => NextResponse.json({ error }, { status });
const CLOSED = "Der Marktplatz ist zurzeit geschlossen.";
const low = (s: string) => s.trim().toLowerCase();
const KIND: Record<GigKind, string> = { unterhalt: "Unterhaltsreinigung", grund: "Grundreinigung", glas: "Glasreinigung", treppenhaus: "Treppenhausreinigung", bau: "Bauendreinigung", sonder: "Sonderreinigung" };

async function who() {
  const s = await currentUser();
  const me = s ? await findUser(s.email) : null;
  if (!s || !me) return null;
  const [own, works] = await Promise.all([adminCompanyOf(me), companyOfUser(me)]);
  return { me, own, demo: marketSide(own?.ownerEmail || me.email, Boolean(s.demo || own?.demo || works?.demo)), client: me.memberRole === "client" && !own, employers: employersIds(me, own) };
}
type Who = NonNullable<Awaited<ReturnType<typeof who>>>;

const staffOf = async (own: NonNullable<Who["own"]>) => new Set([low(own.ownerEmail), ...(await companyMembers(own.id)).map((m) => low(m.email))]);
/** Für das Objekt, sonst rund um den Betrieb. */
async function nearby(w: Who, at: { lat: number; lng: number }, need?: Need, limit?: number) {
  if (!w.own) return [];
  // Blockierte tauchen nirgends auf, auch nicht beim Fragen nach Ersatz.
  const [staff, blocked] = await Promise.all([staffOf(w.own), marketBlocks(w.me.email)]);
  return findPeople({ side: w.demo, staff: new Set([...staff, ...blocked]), at, gigs: await listGigs(w.demo), need, limit });
}

async function data(w: Who, req: Request): Promise<MarketData> {
  const email = low(w.me.email);
  const [pass, gigs, list, person, plan] = await Promise.all([getPass(email), listGigs(w.demo), listJson<Person>("tmax/market/people/"), getPerson(email), listJson<ScheduleEntry>(`tmax/schedule/${encodeURIComponent(email)}/`)]);
  const people = new Map(list.map((p) => [low(p.email), p]));
  // Ohne Profil: grob aus der Verbindung, sonst das erste Objekt, sonst München.
  const h = req.headers;
  const lat = Number(h.get("x-vercel-ip-latitude")), lng = Number(h.get("x-vercel-ip-longitude"));
  const guess = h.get("x-vercel-ip-latitude") && Number.isFinite(lat) && Number.isFinite(lng) ? { city: decodeURIComponent(h.get("x-vercel-ip-city") || ""), zip: "", lat, lng } : null;
  const site = w.own?.sites?.[0];
  const around = guess && !w.demo ? guess : site ? { city: site.city || "", zip: site.zip || "", lat: site.lat, lng: site.lng } : { city: w.demo ? "Landshut" : "München", zip: "", lat: w.demo ? 48.54 : 48.137, lng: w.demo ? 12.15 : 11.575 };
  // Ohne Profil darf man den Umkreis trotzdem ausprobieren (?km=25).
  const ask = Number(new URL(req.url).searchParams.get("km"));
  const here = person ? { city: person.city, zip: person.zip, lat: person.lat, lng: person.lng, radiusKm: person.radiusKm } : { ...around, radiusKm: RADII.includes(ask) ? ask : 50 };
  if (!here.city) here.city = nearestPlace(here.lat, here.lng);
  const from = { lat: here.lat, lng: here.lng };
  const view = (g: Gig, full = false) => gigView(g, email, gigs, people, { full, from });
  const byTime = (a: { date: string; start: string }, b: { date: string; start: string }) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`);
  const blocked = await marketBlocks(email);
  // Eine laufende Zusage bleibt sichtbar, auch nach dem Blockieren: sonst ließe sie sich nicht mehr absagen.
  const foreign = gigs.filter((g) => !w.employers.has(g.companyId) && (!blocked.has(low(g.postedBy)) || g.bookings.some((x) => low(x.email) === email && x.status === "bestaetigt")));
  const team = await getTeam(person?.teamId);
  return {
    pass: passView(pass),
    me: person ? personView(person, gigs) : null,
    here,
    // Getrennte Seiten: Betriebe sehen Leute, Selbstständige sehen Aufträge.
    people: w.own ? (await nearby(w, from)).map((x) => x.view) : null,
    gigs: w.own ? [] : foreign.filter((g) => stateOf(g) === "offen" && distanceMeters(from, g) <= here.radiusKm * 1000).map((g) => ({ ...view(g), ...(person ? { match: matchFor(person, g, gigs, plan) } : {}) })).filter((g) => !g.mine || g.mine.status === "zurueck" || g.mine.status === "abgelehnt").sort((a, b) => Number(b.asked || false) - Number(a.asked || false) || (b.match?.score || 0) - (a.match?.score || 0) || byTime(a, b)).slice(0, 120),
    mine: foreign.map((g) => view(g)).filter((g) => g.mine && g.mine.status !== "zurueck" && g.mine.status !== "abgelehnt").sort((a, b) => byTime(b, a)).slice(0, 60),
    posted: w.own ? gigs.filter((g) => g.companyId === w.own!.id).map((g) => ({ ...view(g, true), ...(g.invited?.length ? { askedKeys: g.invited.map(personKey) } : {}) })).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 80) : null,
    team: team && team.people.length ? teamView(team) : null,
    myEmail: email,
    myName: w.me.name,
  };
}

export async function GET(req: Request) {
  const w = await who();
  if (!w) return bad("Bitte melde dich neu an.", 401);
  if (w.client) return bad("Der Marktplatz ist für Betriebe und Selbstständige.", 403);
  // Belege früherer Zusagen bleiben abrufbar, auch wenn der Marktplatz aus ist.
  if (!MARKET_ON && !new URL(req.url).searchParams.get("deal")) return bad(CLOSED, 404);
  const places = new URL(req.url).searchParams.get("places");
  if (places !== null) return NextResponse.json({ places: searchPlaces(txt(places, 60), 6).map((p) => ({ zip: p.zip, city: p.place, state: p.state })) });
  // Ersatz gesucht: wer passt zu Objekt und Zeit und hat da noch nichts vor?
  if (new URL(req.url).searchParams.get("cover") === "1") {
    if (!w.own) return bad("Nur für die Leitung eines Betriebs.", 403);
    if (w.demo) await ensureDemoMarket(w.own, w.demo);
    const q = new URL(req.url).searchParams;
    const date = txt(q.get("date"), 10), start = txt(q.get("start"), 5), end = txt(q.get("end"), 5), site = low(txt(q.get("site"), 80));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) return bad("Datum und Zeit fehlen.", 400);
    const s = (w.own.sites || []).find((x) => low(x.name) === site && x.lat) || (w.own.sites || []).find((x) => x.lat);
    if (!s) return NextResponse.json({ people: [] });
    return NextResponse.json({ people: (await nearby(w, s, { date, start, end }, 6)).map((x) => x.view) });
  }
  // Beleg zur Zusage als PDF: für die Person selbst und den Betrieb, der vergeben hat.
  const deal = new URL(req.url).searchParams.get("deal");
  if (deal) {
    const g = await getGig(deal), lead = Boolean(g && w.own && g.companyId === w.own.id);
    const pdf = g && sideOf(g.demo) === w.demo ? await dealPdf(g.id, lead ? txt(new URL(req.url).searchParams.get("email"), 120) : low(w.me.email)) : null;
    if (!pdf) return bad("Dazu gibt es keinen Beleg.", 404);
    return new NextResponse(new Uint8Array(pdf.data), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${pdf.name}"`, "Cache-Control": "private, no-store" } });
  }
  if (w.demo) await ensureDemoMarket(w.own, w.demo);
  return NextResponse.json(await data(w, req));
}

export async function POST(req: Request) {
  const w = await who();
  if (!w) return bad("Bitte melde dich neu an.", 401);
  if (!MARKET_ON) return bad(CLOSED, 404);
  if (w.client) return bad("Der Marktplatz ist für Betriebe und Selbstständige.", 403);
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = txt(b.id, 64), email = low(w.me.email), action = txt(b.action, 20);
  if (!(await rateLimitOk(`market:${email}`, 80, 10 * 60_000))) return bad("Kurz langsamer, gleich geht es weiter.", 429);
  const log = (summary: string, target = email) => recordAudit({ actorEmail: email, actorName: w.me.name, targetEmail: target, action: "market.change", summary });
  const tell = async (to: string, kind: "market.booked" | "market.decision" | "market.message", title: string, body: string) => { if (low(to) !== email) await notifyUser({ userEmail: to, kind, title, body }).catch(() => undefined); };
  const first = w.me.name.split(" ")[0];
  const day = (g: Gig) => `${g.date.slice(8)}.${g.date.slice(5, 7)}.`;
  /** Alle, die kommen, müssen freigeschaltet sein. */
  const checked = async (people: { email: string; name: string }[]) => {
    for (const p of people) if (!passOk(await getPass(p.email))) throw new MarketError(low(p.email) === email ? "Schalte dich zuerst frei, dann kannst du Aufträge annehmen." : `${p.name.split(" ")[0]} ist noch nicht freigeschaltet.`, 403);
  };
  /** Gezählt werden nur Zusagen aus dem Marktplatz, nie Schichten aus dem Dienstplan. Wer ständig für denselben Betrieb arbeitet, gilt schnell als angestellt. Das gilt auch für eine Ein-Personen-GmbH (BSG 20.07.2023), darum gibt es keine Ausnahme. */
  const notStaff = async (g: Gig, people: { email: string; name: string }[], leadAsks: boolean) => {
    const all = await listGigs(w.demo);
    for (const p of people) {
      // Wer dort angestellt ist, arbeitet im Dienstplan, nie zusätzlich auf Rechnung. Gilt auch für Leute, die als Team mitkommen.
      const u = await findUser(p.email);
      if (u && employersIds(u, await adminCompanyOf(u)).has(g.companyId)) throw new MarketError(leadAsks ? `${p.name.split(" ")[0]} arbeitet schon bei euch. Plant die Zeit im Dienstplan, nicht über den Marktplatz.` : low(p.email) === email ? "Du arbeitest schon in diesem Betrieb. Zusätzliche Zeit gehört in den Dienstplan, nicht in den Marktplatz." : `${p.name.split(" ")[0]} arbeitet schon in diesem Betrieb und kann hier nicht mitkommen.`, 403);
      if (bondOf(p.email, g, all) <= BOND.stop) continue;
      const who = !leadAsks && low(p.email) === email ? "Du warst" : `${p.name.split(" ")[0]} war`;
      throw new MarketError(`${who} schon an ${BOND.stop} Tagen in ${BOND.days} Tagen für ${leadAsks ? "euch" : g.companyName} da. Hier stoppen wir, weil das nach fester Anstellung aussieht.${leadAsks ? " Stellt die Person an oder klärt den Status vorher bei der Rentenversicherung." : ""}`, 409);
    }
  };
  /** Auftrag des eigenen Betriebs, sonst 403. */
  const ownGig = async () => {
    const g = await getGig(id);
    if (!g || !w.own || g.companyId !== w.own.id) throw new MarketError("Das ist kein Auftrag deines Betriebs.", 403);
    return g;
  };
  /** Ausgewählte Leute fragen, die der Betrieb auch sehen darf. */
  const ask = async (g: Gig, keys: unknown) => {
    const want = new Set((Array.isArray(keys) ? keys : []).map((k) => txt(k, 24)).filter(Boolean).slice(0, 10));
    if (!want.size) return g;
    const found = (await nearby(w, g, undefined, 60)).filter((x) => want.has(x.view.key) && !g.invited?.includes(low(x.person.email)));
    if (!found.length) return g;
    const next = await inviteTo(g.id, found.map((x) => x.person.email));
    for (const x of found) await tell(x.person.email, "market.booked", `${g.companyName} fragt dich an`, `${g.city}, ${day(g)}, ${g.start} bis ${g.end}. Schau dir den Auftrag an und entscheide selbst.`);
    await log(`${found.length} ${found.length === 1 ? "Person" : "Leute"} im Marktplatz gefragt: ${g.city}, ${g.date}.`);
    return next;
  };
  /** Ersatz bei Ausfall: Stand des Einsatzes mitführen. */
  const cover = async (g: Gig) => { if (w.own && g.companyId === w.own.id ? true : Boolean(g.cover)) await coverState(g).catch(() => undefined); };
  try {
    if (action === "profile") {
      const before = await getPerson(w.me.email);
      const p = await savePerson(w.me, w.demo, b);
      // Neu angelegt, wieder eingeschaltet oder mehr Hinweise gewählt: gleich zeigen, was schon passt (Stefan, 17.12.2026).
      if (p.active && (!before || !before.active || (before.alert || "gut") !== (p.alert || "gut"))) after(() => suggestNow(p, w.employers).catch(() => undefined));
      if (!w.me.freelance) await saveUser({ ...w.me, freelance: true });
      await log(`Marktplatz-Profil gespeichert: ${p.city}, ${p.radiusKm} km.`);
    } else if (action === "pass") {
      await savePass(w.me, b, Boolean(w.demo));
      await log("Für den Marktplatz freigeschaltet: Gewerbe, Steuerdaten und Erklärungen hinterlegt.");
    } else if (action === "team.make") {
      await makeTeam(email, txt(b.name, 40));
    } else if (action === "team.join") {
      const t = await joinTeam(email, txt(b.code, 12));
      for (const p of t.people) await tell(p.email, "market.decision", `${first} ist jetzt in eurem Team`, t.name);
    } else if (action === "team.leave") {
      await leaveTeam(email);
    } else if (action === "post") {
      if (!w.own) return bad("Aufträge stellt die Leitung eines Betriebs ein.", 403);
      let g = await postGig(w.own, w.me, b);
      const c = (b.cover || {}) as { event?: unknown; move?: unknown };
      if (txt(c.event, 64) && txt(c.move, 64)) { g = await linkCover(g.id, { event: txt(c.event, 64), move: txt(c.move, 64) }); await cover(g); }
      await ask(g, b.ask);
      const staff = new Set([low(w.own.ownerEmail), ...(await companyMembers(w.own.id)).map((m) => low(m.email))]);
      await log(`Auftrag eingestellt: ${g.city}, ${g.date}, ${g.start} bis ${g.end}, ${g.spots} Plätze.`);
      after(() => announce(g, staff).catch(() => undefined));
    } else if (action === "ask") {
      await ask(await ownGig(), b.people);
    } else if (action === "cancel") {
      const g = await ownGig();
      await cover(await cancelGig(id));
      await log(`Auftrag abgesagt: ${g.city}, ${g.date}.`);
      for (const x of g.bookings.filter((y) => y.status === "bestaetigt" || y.status === "angefragt")) for (const p of x.team?.people || [x]) await tell(p.email, "market.decision", "Auftrag abgesagt", `${g.companyName} hat den Auftrag am ${day(g)} in ${g.city} abgesagt.`);
    } else if (action === "decide") {
      await ownGig();
      const person = low(txt(b.email, 120)), yes = b.yes === true;
      const before = (await getGig(id))!.bookings.find((y) => low(y.email) === person && y.status === "angefragt");
      if (yes && before && !w.demo) await checked(before.team?.people || [before]);
      if (yes && before) await notStaff((await getGig(id))!, before.team?.people || [before], true);
      const g = await decideGig(id, person, yes);
      const won = g.bookings.find((y) => low(y.email) === person && y.status === "bestaetigt");
      if (yes && won) { await recordDeal(g, won, KIND[g.kind]); await cover(g); }
      await log(`${before?.name}: ${yes ? "zugesagt" : "abgelehnt"} (${g.city}, ${g.date}).`, person);
      for (const p of before?.team?.people || (before ? [before] : [])) await tell(p.email, "market.decision", yes ? "Du hast den Auftrag" : "Diesmal nicht", yes ? `${g.companyName} hat zugesagt, ${day(g)} um ${g.start}. Adresse und Kontakt stehen jetzt im Auftrag.` : `${g.companyName} hat sich für jemand anderen entschieden.`);
    } else if (action === "take") {
      if (w.own) throw new MarketError("Als Betrieb vergibst du hier Aufträge. Annehmen geht mit einem Konto für Selbstständige.", 403);
      const mine = await getPerson(email);
      await checked([{ email, name: w.me.name }, ...(b.asTeam === true ? ((await getTeam(mine?.teamId))?.people || []).filter((p) => low(p.email) !== email) : [])]);
      if (b.agree !== true) throw new MarketError("Bitte bestätige die Punkte zum Auftrag.");
      const want = await getGig(id);
      if (want && sideOf(want.demo) === w.demo) await notStaff(want, b.asTeam === true ? (await getTeam(mine?.teamId))?.people || [{ email, name: w.me.name }] : [{ email, name: w.me.name }], false);
      const { gig, booking } = await takeGig(id, w.me, b.asTeam === true, w.demo, w.employers);
      const fix = booking.status === "bestaetigt";
      if (fix) { await recordDeal(gig, booking, KIND[gig.kind]); await cover(gig); }
      await log(`Auftrag ${fix ? "angenommen" : "angefragt"}: ${gig.companyName}, ${gig.city}, ${gig.date}.`);
      await tell(gig.postedBy, "market.booked", `${booking.team ? `${booking.team.name} (${booking.size} Leute)` : w.me.name} ${fix ? "übernimmt" : "möchte übernehmen"}`, `${gig.city}, ${day(gig)}, ${gig.start} bis ${gig.end}`);
      for (const p of booking.team?.people || []) await tell(p.email, "market.booked", `${booking.team!.name}: neuer Auftrag`, `${first} hat für euch ${fix ? "angenommen" : "angefragt"}: ${gig.city}, ${day(gig)}, ${gig.start} bis ${gig.end}`);
    } else if (action === "leave") {
      const g = await leaveGig(id, email);
      await cover(g);
      await log(`Vom Auftrag zurückgetreten: ${g.companyName}, ${g.date}.`);
      await tell(g.postedBy, "market.booked", `${w.me.name} kann doch nicht`, `${g.city}, ${day(g)}, ${g.start} bis ${g.end}. Der Platz ist wieder frei.`);
    } else if (action === "report" || action === "block") {
      const g0 = await getGig(id);
      if (!g0 || sideOf(g0.demo) !== w.demo) return bad("Diesen Auftrag gibt es nicht mehr.", 404);
      const lead = Boolean(w.own && g0.companyId === w.own.id);
      const booking = g0.bookings.find((x) => low(x.email) === (lead ? low(txt(b.email, 120)) : email));
      if (lead && !booking) return bad("Diese Person hat sich nicht gemeldet.", 404);
      const about = lead ? { email: booking!.email, name: booking!.name } : { email: g0.postedBy, name: g0.companyName };
      if (action === "report")
        await reportInMarket({ by: { email, name: w.me.name }, about, gig: { id: g0.id, city: g0.city, date: g0.date, note: g0.note }, words: (booking?.messages || []).filter((m) => low(m.by) === low(about.email)).slice(-10).map((m) => m.text), reason: txt(b.reason, 20), note: txt(b.note, 500), demo: Boolean(w.demo) });
      // Eingangsbestätigung für die meldende Person (Art. 16 DSA).
      if (action === "report") await notifyUser({ userEmail: email, kind: "market.decision", title: "Deine Meldung ist angekommen", body: `${g0.city}, ${day(g0)}. Ein Mensch sieht sie sich an.` }).catch(() => undefined);
      if (action === "block" || b.block === true) await blockInMarket(email, about.email);
      await log(`${action === "report" ? "Gemeldet" : "Blockiert"} im Marktplatz: ${about.name}.`, about.email);
    } else if (action === "write" || action === "rate") {
      const g0 = await getGig(id);
      if (!g0 || sideOf(g0.demo) !== w.demo) return bad("Diesen Auftrag gibt es nicht mehr.", 404);
      const lead = Boolean(w.own && g0.companyId === w.own.id);
      const person = lead ? low(txt(b.email, 120)) : email;
      const text = txt(b.text, 600);
      if (action === "write") {
        if (!text) return bad("Da steht noch nichts.", 400);
        if ((await marketBlocks(email)).has(low(lead ? person : g0.postedBy))) return bad("Ihr habt keinen Kontakt mehr.", 403);
        const g = await writeGig(id, person, { email, name: w.me.name }, text);
        await tell(lead ? person : g.postedBy, "market.message", lead ? g.companyName : first, text.slice(0, 140));
      } else {
        await rateGig(id, person, lead ? "forWorker" : "forLead", Number(b.stars), text.slice(0, 300));
        await log(`Bewertung abgegeben: ${Number(b.stars)} Sterne.`, lead ? person : g0.postedBy);
      }
    } else return bad("Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal.", 400);
  } catch (e) {
    if (e instanceof MarketError) return bad(e.message, e.status);
    throw e;
  }
  return NextResponse.json(await data(w, req));
}
