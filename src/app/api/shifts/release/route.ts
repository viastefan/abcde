import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers, companyOfUser, mergeCompany } from "@/lib/company";
import { distanceMeters, matchSite } from "@/lib/geo";
import { notifyUser } from "@/lib/notify";
import { recordProtocol } from "@/lib/protocol";
import { rateLimitOk } from "@/lib/ratelimit";
import { currentUser } from "@/lib/session";
import { entryConflicts, loadPerson, planningSettings } from "@/lib/assignment";
import { dayDe } from "@/lib/shift-request";
import { entriesAt } from "@/lib/workdata";
import { askRelease, EARLY_ASK, PLAN_ASK, takeReminder, type StartRelease, cleanPoint, decideRelease, farReasonLabel, farText, getRelease, isFarReason, listReleases, sitePrecise } from "@/lib/startgate";

/**
 * Start weiter weg als erlaubt (lib/startgate).
 *  GET    Leitung: offene Bitten der Firma. Alle: die eigene letzte Bitte von heute.
 *  POST   Angestellte bitten um eine einmalige Freigabe { site, why, note?, geo }.
 *         Früher als geplant anfangen: { why: "frueher", entryId, note? }; Nello prüft Plan und Ruhezeit und schreibt das dazu.
 *         Keine Antwort nach fünf Minuten: { again: id }, Nello fragt die Leitung genau einmal nach.
 *  PATCH  Leitung entscheidet { id, ok } und kann mit { pin: true } den Punkt des Objekts dorthin setzen, wo die Person steht.
 *         Leitung am Objekt selbst: { site, pin: true, geo } setzt den Punkt auf den eigenen Standort.
 */
const low = (s: string) => s.trim().toLowerCase();

async function who() {
  const session = await currentUser();
  const me = session ? await findUser(session.email) : null;
  if (!me) return null;
  const company = await companyOfUser(me);
  const lead = company ? company.ownerEmail === low(me.email) || (await adminCompanyOf(me))?.id === company.id : false;
  return { me, company, lead };
}

export async function GET() {
  const w = await who();
  if (!w) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (!w.company) return NextResponse.json({ open: [], mine: null });
  const all = await listReleases(w.company.id);
  const today = Date.now() - 12 * 3600_000;
  const mine = all.find((r) => low(r.userEmail) === low(w.me.email) && Date.parse(r.at) > today) || null;
  const view = (r: (typeof all)[number]) => ({ id: r.id, userName: r.userName, userEmail: r.userEmail, site: r.site, why: r.why, whyText: farReasonLabel(r.why), note: r.note, distanceM: r.distanceM, plan: r.plan, check: r.check, remindedAt: r.remindedAt, at: r.at, status: r.status, byName: r.byName, usedAt: r.usedAt, canPin: r.why === "punkt" && Boolean(r.geo) });
  return NextResponse.json({ open: w.lead ? all.filter((r) => r.status === "offen" && Date.parse(r.at) > today).map(view) : [], mine: mine ? view(mine) : null });
}

export async function POST(req: Request) {
  const w = await who();
  if (!w) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (!w.company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 404 });
  if (!(await rateLimitOk(`startfrei:${low(w.me.email)}`, 8, 3600_000))) return NextResponse.json({ error: "Das war oft genug. Ruf deine Leitung kurz an." }, { status: 429 });
  const body = await req.json().catch(() => ({}));
  if (typeof body.again === "string") {
    const mine = await getRelease(w.company.id, body.again);
    if (!mine || low(mine.userEmail) !== low(w.me.email)) return NextResponse.json({ error: "Diese Bitte gibt es nicht mehr." }, { status: 404 });
    const rec = await takeReminder(w.company.id, mine.id);
    if (rec) await tellLeads(w.company, rec, true);
    return NextResponse.json({ asked: Boolean(rec) });
  }
  if (body.why === EARLY_ASK) return early(w.company, w.me, body);
  const site = matchSite(w.company.sites, String(body.site || ""));
  if (!site) return NextResponse.json({ error: "Objekt nicht gefunden." }, { status: 404 });
  // Kein Einsatz im Plan: die Leitung gibt den Start für heute an diesem Objekt einmal frei.
  if (body.why === PLAN_ASK) {
    const rec = await askRelease({ id: randomUUID(), companyId: w.company.id, userEmail: low(w.me.email), userName: w.me.name || w.me.email, site: site.name, why: PLAN_ASK, note: typeof body.note === "string" ? body.note.trim().slice(0, 200) || undefined : undefined });
    const name = (w.me.name || w.me.email).split(" ")[0];
    const leads = (await companyMembers(w.company.id).catch(() => [])).filter((m) => m.memberRole === "admin").map((m) => low(m.email));
    for (const to of new Set([low(w.company.ownerEmail), ...leads])) {
      if (to === low(w.me.email)) continue;
      await notifyUser({ userEmail: to, companyId: w.company.id, kind: "location.request", title: `${name} möchte heute bei „${site.name}" arbeiten`, body: `Dort ist heute nichts für ${name} geplant.${rec.note ? ` „${rec.note}“` : ""} Gib den Start frei oder plane den Einsatz.` }).catch(() => undefined);
    }
    return NextResponse.json({ release: { id: rec.id, status: rec.status, at: rec.at } }, { status: 201 });
  }
  if (!isFarReason(body.why) || body.why === "unterwegs" || body.why === "objekt") return NextResponse.json({ error: "Wähle einen Grund." }, { status: 400 });
  const geo = cleanPoint(body.geo);
  const rec = await askRelease({
    id: randomUUID(),
    companyId: w.company.id,
    userEmail: low(w.me.email),
    userName: w.me.name || w.me.email,
    site: site.name,
    why: body.why,
    note: typeof body.note === "string" ? body.note.trim().slice(0, 200) || undefined : undefined,
    geo,
    distanceM: geo && sitePrecise(site) ? Math.round(distanceMeters(geo, site)) : undefined,
  });
  const first = (w.me.name || w.me.email).split(" ")[0];
  const admins = (await companyMembers(w.company.id).catch(() => [])).filter((m) => m.memberRole === "admin").map((m) => low(m.email));
  for (const to of new Set([low(w.company.ownerEmail), ...admins])) {
    if (to === low(w.me.email)) continue;
    await notifyUser({
      userEmail: to,
      companyId: w.company.id,
      kind: "location.request",
      title: `${first} möchte starten, ist aber nicht am Objekt`,
      body: `${site.name}${rec.distanceM ? `, ${farText(rec.distanceM)} entfernt` : ""}. ${farReasonLabel(rec.why)}${rec.note ? `: ${rec.note}` : "."}`,
    }).catch(() => undefined);
  }
  return NextResponse.json({ release: { id: rec.id, status: rec.status, at: rec.at } }, { status: 201 });
}

/** Push an alle, die entscheiden dürfen. `again`: Nello fragt ein zweites Mal. */
async function tellLeads(company: { id: string; ownerEmail: string }, rec: StartRelease, again = false) {
  const first = rec.userName.split(" ")[0], p = rec.plan;
  const admins = (await companyMembers(company.id).catch(() => [])).filter((m) => m.memberRole === "admin").map((m) => low(m.email));
  for (const to of new Set([low(company.ownerEmail), ...admins])) {
    if (to === low(rec.userEmail)) continue;
    await notifyUser({
      userEmail: to,
      companyId: company.id,
      kind: "location.request",
      title: again ? `${first} wartet noch auf deine Antwort` : `${first} möchte früher anfangen`,
      body: `${rec.site}, geplant ${p ? `${dayDe(p.date)}, ${p.startTime} Uhr` : ""}. ${rec.note ? `„${rec.note}“ ` : ""}${rec.check ? `Nello: ${rec.check.text}` : ""}`.trim(),
    }).catch(() => undefined);
  }
}

/** „Jetzt schon starten?" vor der geplanten Zeit: eigener Einsatz, höchstens zwölf Stunden vorher. */
async function early(company: NonNullable<Awaited<ReturnType<typeof companyOfUser>>>, me: NonNullable<Awaited<ReturnType<typeof findUser>>>, body: { entryId?: unknown; note?: unknown }) {
  const entry = (await entriesAt(company.id, me.email)).find((e) => e.id === body.entryId);
  if (!entry) return NextResponse.json({ error: "Diesen Einsatz gibt es nicht mehr." }, { status: 404 });
  const now = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const today = `${now.year}-${now.month}-${now.day}`, clock = `${now.hour}:${now.minute}`;
  const left = (Date.parse(`${entry.date}T${entry.startTime}:00Z`) - Date.parse(`${today}T${clock}:00Z`)) / 60_000;
  if (left <= 0) return NextResponse.json({ error: "Die Schicht ist schon dran. Du kannst einfach starten." }, { status: 400 });
  if (left > 12 * 60) return NextResponse.json({ error: "So früh geht es noch nicht. Frag ab zwölf Stunden vorher." }, { status: 400 });
  // Nello prüft mit den festen Regeln des Plans, nicht mit einem Sprachmodell: gleiche Länge, nur ab jetzt.
  const long = entry.endTime ? (Date.parse(`2027-01-01T${entry.endTime}:00Z`) - Date.parse(`2027-01-01T${entry.startTime}:00Z`) + 86400_000) % 86400_000 : 0;
  const end = long ? new Date(Date.parse(`${today}T${clock}:00Z`) + long).toISOString().slice(11, 16) : undefined;
  const person = await loadPerson(company.id, me).catch(() => null);
  const hits = person ? entryConflicts({ ...person, entries: person.entries.filter((e) => e.id !== entry.id) }, { date: today, startTime: clock, endTime: end }, planningSettings(company)) : [];
  const check = hits.length ? { ok: false, text: hits[0].message } : { ok: true, text: "Plan und Ruhezeit passen." };
  const rec = await askRelease({
    id: randomUUID(), companyId: company.id, userEmail: low(me.email), userName: me.name || me.email, site: entry.label || entry.title, why: EARLY_ASK,
    note: typeof body.note === "string" ? body.note.trim().slice(0, 200) || undefined : undefined,
    plan: { entryId: entry.id, date: entry.date, startTime: entry.startTime, endTime: entry.endTime }, check,
  });
  await tellLeads(company, rec);
  return NextResponse.json({ release: { id: rec.id, status: rec.status, at: rec.at, check } }, { status: 201 });
}

export async function PATCH(req: Request) {
  const w = await who();
  if (!w) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (!w.company || !w.lead) return NextResponse.json({ error: "Das entscheidet die Leitung." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const company = w.company;

  /** Punkt des Objekts neu setzen: der Name und die Adresse bleiben, nur der Ort wird genau. */
  const pin = async (siteName: string, at: { lat: number; lng: number }) => {
    const sites = (company.sites || []).map((s) => (low(s.name) === low(siteName) ? { ...s, lat: at.lat, lng: at.lng, pinned: true } : s));
    await mergeCompany(company, { ...company, sites });
    await recordProtocol(company.id, { kind: "log", actorEmail: w.me.email, actorName: w.me.name, summary: `Standort von „${siteName}" neu gesetzt` }).catch(() => undefined);
  };

  if (!body.id && body.pin === true) {
    const site = matchSite(company.sites, String(body.site || ""));
    const geo = cleanPoint(body.geo);
    if (!site || !geo) return NextResponse.json({ error: "Dafür brauche ich deinen Standort." }, { status: 400 });
    if ((geo.accuracy || 0) > 150) return NextResponse.json({ error: "Dein Standort ist gerade zu ungenau. Geh kurz ins Freie und versuch es noch einmal." }, { status: 400 });
    await pin(site.name, geo);
    return NextResponse.json({ ok: true, site: site.name });
  }

  const before = await getRelease(company.id, String(body.id || ""));
  if (!before) return NextResponse.json({ error: "Diese Bitte gibt es nicht mehr." }, { status: 404 });
  const rec = await decideRelease(company.id, before.id, body.ok === true, { email: w.me.email, name: w.me.name || w.me.email });
  if (!rec) return NextResponse.json({ error: "Darüber ist schon entschieden." }, { status: 409 });
  if (body.ok === true && body.pin === true && rec.why === "punkt" && rec.geo && (rec.geo.accuracy || 0) <= 150) await pin(rec.site, rec.geo);
  await notifyUser({
    userEmail: rec.userEmail,
    companyId: company.id,
    kind: "location.decision",
    title: rec.status === "frei" ? "Du kannst starten" : rec.why === EARLY_ASK ? "Bitte erst zur geplanten Zeit" : rec.why === PLAN_ASK ? "Heute bitte nicht dort starten" : "Start bitte erst am Objekt",
    body: rec.status !== "frei" && rec.why === EARLY_ASK ? `${rec.byName || "Deine Leitung"} möchte, dass du „${rec.site}“ wie geplant um ${rec.plan?.startTime || "?"} Uhr anfängst.` : rec.status === "frei" ? `${rec.byName || "Deine Leitung"} hat den Start für „${rec.site}" freigegeben. Tippe auf „Schicht starten".` : `${rec.byName || "Deine Leitung"} möchte, dass du „${rec.site}" erst vor Ort startest.`,
  }).catch(() => undefined);
  await recordProtocol(company.id, { kind: "log", actorEmail: w.me.email, actorName: w.me.name, summary: `${rec.why === EARLY_ASK ? "Früherer Start" : rec.why === PLAN_ASK ? "Start ohne Plan" : "Start nicht am Objekt"} ${rec.status === "frei" ? "freigegeben" : "abgelehnt"} · ${rec.userName} · ${rec.site} · ${farReasonLabel(rec.why)}` }).catch(() => undefined);
  return NextResponse.json({ release: { id: rec.id, status: rec.status } });
}
