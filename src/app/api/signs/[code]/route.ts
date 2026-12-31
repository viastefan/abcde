import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { companyMembers } from "@/lib/company";
import { complaintPath, listComplaints } from "@/lib/complaints";
import { notifyUser } from "@/lib/notify";
import { berlinDateStr } from "@/lib/planist";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";
import { KIND_LABEL, newTicket, openSign, publicSign, SIGN_KINDS, ticketState, type SignHit, type SignKind } from "@/lib/signs";
import { teamView } from "@/lib/signs-team";
import { currentUser } from "@/lib/session";
import { getJson, putJson, updateJson } from "@/lib/store";
import { changeRating, cleanStars, cleanTags, cleanText, newRating, ratingPath, type Rating } from "@/lib/ratings";
import { leadMails } from "@/lib/submit/complaint";
import type { Complaint } from "@/lib/types";
import { shiftsAt } from "@/lib/workdata";

/**
 * Ein gescanntes Raum-Schild, offen für jeden (Regeln: lib/signs.ts).
 *  GET  ?m=<Zettel>   Raum, Tag der letzten Reinigung, Stand der eigenen Meldung; fürs Team dazu Aufgaben und Priorität
 *  POST {kind, text, photo}   Meldung ohne Konto, landet als Beanstandung bei der Leitung
 *  POST {stars, tags, text, id}   Bewertung ohne Konto (lib/ratings.ts); mit id wird die eigene von heute geändert
 *  POST {report}   Team: eine Meldung zu diesem Raum ist erledigt
 */
export const dynamic = "force-dynamic";
const HOUR = 3600_000;
const head = { "Cache-Control": "no-store" };
const gone = () => NextResponse.json({ error: "gone" }, { status: 404, headers: head });
type Ctx = { params: Promise<{ code: string }> };

export async function GET(req: Request, { params }: Ctx) {
  // Bremst nur das Ausprobieren fremder Codes; ein Büro hinter einer Adresse scannt problemlos.
  if (!(await rateLimitOk(`schild:ip:${clientIp(req)}`, 240, HOUR))) return NextResponse.json({ error: "slow" }, { status: 429, headers: head });
  const hit = await openSign((await params).code);
  if (!hit) return gone();
  const q = new URL(req.url).searchParams, m = q.get("m"), r = q.get("b") || "";
  const [mine, team, rated] = await Promise.all([m ? ticketState(m, hit.company.id) : null, teamView(hit), /^[0-9a-f-]{36}$/.test(r) ? getJson<Rating>(ratingPath(hit.company.id, r)) : null]);
  const today = rated && rated.room === hit.room.name && rated.day === berlinDateStr(new Date()) ? rated.stars : 0;
  return NextResponse.json({ ...publicSign(hit), mine, team, stars: today }, { headers: head });
}

/** Neu gespeichert, damit Ort und Gerät aus dem Foto verschwinden und nichts anderes als ein Bild ankommt. */
async function cleanPhoto(v: unknown): Promise<string | null> {
  const m = typeof v === "string" && v.length <= 4_000_000 ? /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(v) : null;
  if (!m) return null;
  try {
    const sharp = (await import("sharp")).default;
    const out = await sharp(Buffer.from(m[1], "base64"), { limitInputPixels: 40_000_000 }).rotate().resize(1400, 1400, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 74 }).toBuffer();
    return `data:image/jpeg;base64,${out.toString("base64")}`;
  } catch { return null; }
}

export async function POST(req: Request, { params }: Ctx) {
  const hit = await openSign((await params).code);
  if (!hit) return gone();
  const { company, sheet, room, sign } = hit;
  const b = await req.json().catch(() => ({}));
  // Unsichtbares Feld: wer es ausfüllt, ist ein Programm.
  if (b.web) return NextResponse.json({ ok: true, ticket: "" }, { headers: head });
  if (b.stars !== undefined) return rate(req, hit, b);
  if (b.report) return solved(hit, String(b.report));
  const kind: SignKind | null = (SIGN_KINDS as readonly string[]).includes(b.kind) ? b.kind : null;
  const text = typeof b.text === "string" ? b.text.replace(/[\u0000-\u0008\u000b-\u001f]/g, "").trim().slice(0, 600) : "";
  if (!kind || (kind === "sonst" && !text && !b.photo)) return NextResponse.json({ error: "empty" }, { status: 400, headers: head });
  if (!(await rateLimitOk(`schild:neu:${clientIp(req)}`, 12, HOUR)) || !(await rateLimitOk(`schild:raum:${sign.code}`, 20, 24 * HOUR)) || !(await rateLimitOk(`schild:firma:${company.id}`, 200, 24 * HOUR)))
    return NextResponse.json({ error: "slow" }, { status: 429, headers: head });

  const photo = b.photo ? await cleanPhoto(b.photo) : null;
  if (b.photo && !photo) return NextResponse.json({ error: "photo" }, { status: 400, headers: head });
  const today = berlinDateStr(new Date());
  // „Seife fehlt" melden an einem Tag oft mehrere. Ohne Neues zählt das nur hoch, statt die Leitung zehnmal zu rufen.
  if (!text && !photo) {
    const same = (await listComplaints(company.id)).find((c) => c.source === "schild" && c.kind === kind && c.siteName === sheet.siteName && c.room === room.name && c.status !== "erledigt" && berlinDateStr(new Date(c.createdAt)) === today);
    if (same) {
      await updateJson<Complaint>(complaintPath(company.id, same.id), (cur) => (cur ? { ...cur, again: (cur.again || 0) + 1 } : undefined));
      return NextResponse.json({ ok: true, ticket: await newTicket(company.id, same.id) }, { headers: head });
    }
  }
  // Arbeitet gerade genau eine Person an diesem Objekt, geht es direkt an sie. Die Leitung kann es jederzeit anders zuteilen.
  const team = (await companyMembers(company.id)).filter((m) => m.memberRole !== "client");
  const site = sheet.siteName.trim().toLowerCase();
  const there = (await Promise.all(team.map(async (m) => ((await shiftsAt(company.id, m.email).catch(() => [])).some((s) => (s.status === "running" || s.status === "paused") && (s.label || "").trim().toLowerCase() === site) ? m : null)))).filter((m) => m !== null);
  const who = there.length === 1 ? there[0] : null;
  const label = KIND_LABEL[kind];
  const complaint: Complaint = {
    id: randomUUID(), companyId: company.id, fromEmail: "", fromName: "Raum-Schild", fromLead: false, source: "schild", kind,
    siteName: sheet.siteName, room: room.name, text: text ? (kind === "sonst" ? text : `${label}. ${text}`) : label,
    ...(photo ? { photos: [photo] } : {}),
    ...(who ? { assigneeEmail: who.email.toLowerCase(), assigneeName: who.name } : {}),
    status: "offen", createdAt: new Date().toISOString(),
  };
  await putJson(complaintPath(company.id, complaint.id), complaint);
  const title = `${label}: ${room.name}, ${sheet.siteName}`;
  const tell = new Map((await leadMails(company)).map((e) => [e, who ? `${who.name.split(" ")[0]} ist gerade dort und hat es bekommen.` : "Über das Raum-Schild gemeldet."]));
  if (who) tell.set(who.email.toLowerCase(), "Gerade über das Raum-Schild gemeldet, du bist vor Ort.");
  for (const [email, line] of tell) await notifyUser({ userEmail: email, companyId: company.id, kind: "report", title, body: text ? `${text.slice(0, 160)} ${line}` : line, ref: { type: "complaint", id: complaint.id, email: "" } }).catch(() => undefined);
  return NextResponse.json({ ok: true, ticket: await newTicket(company.id, complaint.id) }, { status: 201, headers: head });
}

/** Ein Tipp auf die Sterne genügt. Wer selbst zum Team gehört, bewertet nicht. Schwache Werte sieht die Leitung sofort, höchstens dreimal am Tag je Objekt. */
async function rate(req: Request, hit: SignHit, b: Record<string, unknown>) {
  const { company, sheet, room, sign } = hit, stars = cleanStars(b.stars), ip = clientIp(req), day = berlinDateStr(new Date());
  if (!stars) return NextResponse.json({ error: "empty" }, { status: 400, headers: head });
  if (await teamView(hit)) return NextResponse.json({ error: "team" }, { status: 403, headers: head });
  if (!(await rateLimitOk(`schild:stern:${ip}`, 60, HOUR))) return NextResponse.json({ error: "slow" }, { status: 429, headers: head });
  const patch = { stars, tags: cleanTags(b.tags, stars), text: cleanText(b.text) };
  if (typeof b.id === "string" && b.id) {
    const r = await changeRating(company.id, b.id, (x) => x.source === "schild" && x.site === sheet.siteName && x.room === room.name && x.day === day && !x.praised, patch);
    if (r) return NextResponse.json({ ok: true, id: r.id }, { headers: head });
  }
  if (!(await rateLimitOk(`schild:stern-neu:${sign.code}:${ip}`, 8, 24 * HOUR)) || !(await rateLimitOk(`schild:stern-raum:${sign.code}`, 80, 24 * HOUR))) return NextResponse.json({ error: "slow" }, { status: 429, headers: head });
  const r = await newRating({ companyId: company.id, site: sheet.siteName, room: room.name, source: "schild", day, stars, ...(patch.tags.length ? { tags: patch.tags } : {}), ...(patch.text ? { text: patch.text } : {}) });
  if (stars <= 2 && (await rateLimitOk(`schild:stern-ruf:${company.id}:${sign.siteId}`, 3, 24 * HOUR))) {
    for (const email of await leadMails(company)) await notifyUser({ userEmail: email, companyId: company.id, kind: "report", title: `${stars} von 5 Sternen: ${room.name}, ${sheet.siteName}`, body: "Gerade über das Raum-Schild bewertet.", ref: { type: "rating", id: r.id, email: "" } }).catch(() => undefined);
  }
  return NextResponse.json({ ok: true, id: r.id }, { status: 201, headers: head });
}

/** Jemand aus dem Team steht davor und hat es behoben. Die meldende Person sieht den neuen Stand am Schild, die Leitung bekommt Bescheid. */
async function solved(hit: SignHit, id: string) {
  const session = await currentUser(), team = await teamView(hit);
  if (!session || !team) return NextResponse.json({ error: "team" }, { status: 403, headers: head });
  if (!team.reports.some((r) => r.id === id)) return gone();
  let first = false;
  const c = await updateJson<Complaint>(complaintPath(hit.company.id, id), (cur) => {
    first = Boolean(cur && cur.status !== "erledigt");
    return cur && first ? { ...cur, status: "erledigt", statusBy: session.email.toLowerCase(), statusByName: session.name, statusAt: new Date().toISOString() } : undefined;
  });
  if (first && c && !team.lead) for (const email of await leadMails(hit.company)) await notifyUser({ userEmail: email, companyId: hit.company.id, kind: "report", title: `Erledigt: ${hit.room.name}, ${hit.sheet.siteName}`, body: `${session.name.split(" ")[0]} hat es gleich vor Ort behoben: ${c.text.slice(0, 140)}`, ref: { type: "complaint", id: c.id, email: "" } }).catch(() => undefined);
  return NextResponse.json({ ok: true }, { headers: head });
}
