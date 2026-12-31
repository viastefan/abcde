import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { isClientOf, ownSites } from "@/lib/client-gate";
import { companyMembers, companyOfUser, leadsCompany } from "@/lib/company";
import { complaintPath } from "@/lib/complaints";
import { APP_DE } from "@/lib/i18n/app-de";
import type { Company, Complaint, StoredUser } from "@/lib/types";
import { awardSafe } from "@/lib/game";
import { notifyUser } from "@/lib/notify";
import { berlinDateStr } from "@/lib/planist";
import { rateLimitOk } from "@/lib/ratelimit";
import { changeRating, cleanStars, cleanTags, cleanText, demoRatings, listRatings, newRating, ratingPath, ratingSummary, type Rating } from "@/lib/ratings";
import { currentUser } from "@/lib/session";
import { getJson, putJson, updateJson } from "@/lib/store";
import { leadMails } from "@/lib/submit/complaint";
import { shiftsAt } from "@/lib/workdata";

/**
 * Bewertungen (Regeln: lib/ratings.ts).
 *  GET   Leitung: Schnitt, Verlauf, Objekte, Stimmen. Auftraggeber: seine Objekte und seine letzten Bewertungen.
 *  POST  {site, stars, tags, text}   Auftraggeber bewertet sein Objekt, einmal am Tag, danach ändert er dieselbe
 *  POST  {praise: id}                Leitung gibt ein Lob an alle weiter, die dort zuletzt gearbeitet haben
 *  POST  {follow: id}                Leitung macht aus einer schwachen Bewertung eine Beanstandung zum Nachbessern
 */
const bad = (error: string, status: number) => NextResponse.json({ error }, { status });
const low = (s?: string) => (s || "").trim().toLowerCase();

async function who() {
  const session = await currentUser(), me = session ? await findUser(session.email) : null;
  if (!me) return { stop: bad("Bitte melde dich neu an.", 401) };
  const company = await companyOfUser(me);
  if (!company) return { stop: bad("Du bist noch in keiner Firma.", 404) };
  const lead = leadsCompany(me, company), client = isClientOf(me, company);
  if (!lead && !client) return { stop: bad("Bewertungen sieht die Leitung.", 403) };
  return { me, company, lead, mine: client ? ownSites(me, company.sites).map((s) => s.name) : [] };
}

export async function GET() {
  const w = await who();
  if ("stop" in w) return w.stop!;
  let all = await listRatings(w.company.id);
  if (!all.length && w.company.demo) all = await demoRatings(w.company.id, (w.company.sites || []).map((s) => s.name));
  if (!w.lead) {
    const today = berlinDateStr(new Date());
    return NextResponse.json({ lead: false, sites: w.mine, items: all.filter((r) => r.source === "kunde" && low(r.byEmail) === low(w.me.email)).slice(0, 20).map((r) => ({ id: r.id, site: r.site, stars: r.stars, tags: r.tags || [], text: r.text || "", at: r.at, today: r.day === today })) });
  }
  return NextResponse.json({
    lead: true, ...ratingSummary(all),
    items: all.slice(0, 120).map((r) => ({ id: r.id, site: r.site, room: r.room || "", stars: r.stars, tags: r.tags || [], text: r.text || "", at: r.at, from: r.source === "kunde" ? r.byName || "" : "", praised: r.praised?.to ?? null, followed: Boolean(r.complaint) })),
  });
}

export async function POST(req: Request) {
  const w = await who();
  if ("stop" in w) return w.stop!;
  const { me, company } = w, b = await req.json().catch(() => ({}));
  if (b.follow) return w.lead ? follow(w.company, me, String(b.follow)) : bad("Das darf nur die Leitung.", 403);
  if (b.praise) return w.lead ? praise(company.id, String(b.praise)) : bad("Das darf nur die Leitung.", 403);

  const stars = cleanStars(b.stars), site = w.mine.find((s) => s === b.site);
  if (!site) return bad("Bewerten kann der Auftraggeber dieses Objekts.", 403);
  if (!stars) return bad("Wähl ein bis fünf Sterne.", 400);
  if (!(await rateLimitOk(`bewertung:${low(me.email)}`, 40, 24 * 3600_000))) return bad("Für heute reicht es. Danke.", 429);
  const patch = { stars, tags: cleanTags(b.tags, stars), text: cleanText(b.text) }, today = berlinDateStr(new Date());
  const old = (await listRatings(company.id)).find((r) => r.source === "kunde" && low(r.byEmail) === low(me.email) && r.site === site && r.day === today);
  if (old && (await changeRating(company.id, old.id, (r) => !r.praised, patch))) return NextResponse.json({ ok: true, id: old.id });
  const r = await newRating({ companyId: company.id, site, source: "kunde", byName: me.name, byEmail: low(me.email), day: today, stars, ...(patch.tags.length ? { tags: patch.tags } : {}), ...(patch.text ? { text: patch.text } : {}) });
  for (const email of await leadMails(company)) await notifyUser({ userEmail: email, companyId: company.id, kind: "report", title: `${stars} von 5 Sternen: ${site}`, body: patch.text || `${me.name} hat bewertet.`, ref: { type: "rating", id: r.id, email: low(me.email) } }).catch(() => undefined);
  return NextResponse.json({ ok: true, id: r.id }, { status: 201 });
}

/** Lob weitergeben: an alle, die in den 48 Stunden davor an diesem Objekt gearbeitet haben. Jede Bewertung nur einmal. */
async function praise(companyId: string, id: string) {
  const r = /^[0-9a-f-]{36}$/.test(id) ? await getJson<Rating>(ratingPath(companyId, id)) : null;
  if (!r) return bad("Diese Bewertung gibt es nicht mehr.", 404);
  if (r.stars < 4) return bad("Weitergeben geht ab vier Sternen.", 400);
  if (r.praised) return NextResponse.json({ ok: true, to: r.praised.to });
  const until = Date.parse(r.at), team = (await companyMembers(companyId)).filter((m) => m.memberRole !== "client");
  const there = (await Promise.all(team.map(async (m) => ((await shiftsAt(companyId, m.email).catch(() => [])).some((s) => low(s.label) === low(r.site) && Date.parse(s.startAt) <= until && (!s.endAt || Date.parse(s.endAt) >= until - 48 * 3600_000)) ? m : null)))).filter((m) => m !== null);
  if (!there.length) return bad("In den zwei Tagen davor hat dort niemand gearbeitet.", 409);
  let first = false;
  await updateJson<Rating>(ratingPath(companyId, id), (cur) => { first = Boolean(cur && !cur.praised); return cur && first ? { ...cur, praised: { at: new Date().toISOString(), to: there.length } } : undefined; });
  if (first) for (const m of there) {
    await awardSafe({ companyId, userEmail: m.email, kind: "kunde", coins: 0, reason: `Lob vom Kunden: ${r.site}`, refId: r.id });
    await notifyUser({ userEmail: m.email, companyId, kind: "report", title: `${r.stars} Sterne für ${r.room ? `${r.room}, ` : ""}${r.site}`, body: r.text ? `„${r.text.slice(0, 180)}“` : "Danke für deine Arbeit dort." }).catch(() => undefined);
  }
  return NextResponse.json({ ok: true, to: there.length });
}

/** Aus einer schwachen Bewertung wird eine Beanstandung. Zuteilen geht dort. */
async function follow(company: Company, me: StoredUser, id: string) {
  const r = /^[0-9a-f-]{36}$/.test(id) ? await getJson<Rating>(ratingPath(company.id, id)) : null;
  if (!r) return bad("Diese Bewertung gibt es nicht mehr.", 404);
  if (r.complaint) return NextResponse.json({ ok: true, complaint: r.complaint });
  const words = [r.text, ...(r.tags || []).map((t) => APP_DE[`rt.${t}` as keyof typeof APP_DE])].filter(Boolean).join(". ") || "Bitte noch einmal ansehen";
  const c: Complaint = { id: randomUUID(), companyId: company.id, fromEmail: me.email.toLowerCase(), fromName: me.name, fromLead: true, siteName: r.site, ...(r.room ? { room: r.room } : {}), text: `Bewertet mit ${r.stars} von 5 Sternen. ${words}`, status: "offen", createdAt: new Date().toISOString() };
  let first = false;
  await updateJson<Rating>(ratingPath(company.id, id), (cur) => { first = Boolean(cur && !cur.complaint); return cur && first ? { ...cur, complaint: c.id } : undefined; });
  if (first) await putJson(complaintPath(company.id, c.id), c);
  return NextResponse.json({ ok: true, complaint: c.id });
}
