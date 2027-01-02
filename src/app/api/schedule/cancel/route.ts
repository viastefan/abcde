/**
 * Einsätze absagen mit Grund (Stefan, 02.01.2027, Punkt 60): die Leitung streicht einen oder mehrere Einsätze, jede betroffene Person
 * bekommt sofort eine Nachricht mit dem Grund (lib/plan-cancel). Derselbe Weg für die Karte im Gespräch mit Nello, den Kalender und
 * das Werkzeug `schifta_schedule_cancel_many`.
 *
 *  POST { items: [{ entryId, email }], reason?: unwetter | kunde | geschlossen | planung, note? }
 *  GET  ?date=&site=  → Gründe zur Auswahl und, wenn der Ort bekannt ist, ein Hinweis auf Sturm, starken Schnee oder Glätte.
 *
 * Nur wer die Firma führt. Wer selbst eingeplant ist und nicht kann, nimmt weiter `api/schedule/request` (Anfrage an die Leitung).
 */
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf } from "@/lib/company";
import { CANCEL_REASONS, cancelEntries, isCancelReason } from "@/lib/plan-cancel";
import { currentUser } from "@/lib/session";
import { dayDe } from "@/lib/shift-request";
import { warnungen } from "@/lib/wetter";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function lead() {
  const session = await currentUser();
  if (!session) return { error: fail("Bitte melde dich neu an.", 401) };
  const me = await findUser(session.email);
  const company = me ? await adminCompanyOf(me) : null;
  if (!me || !company) return { error: fail("Absagen für das Team darf nur die Leitung.", 403) };
  return { me, company };
}

export async function GET(req: Request) {
  const l = await lead();
  if ("error" in l) return l.error;
  const q = new URL(req.url).searchParams;
  const date = q.get("date") || "", name = (q.get("site") || "").trim().toLowerCase();
  const site = (l.company.sites || []).find((s) => s.name.trim().toLowerCase() === name && s.lat && s.lng);
  const found = site && DATE.test(date) ? await warnungen({ lat: site.lat, lng: site.lng, name: site.city || site.name }, [date]).catch(() => []) : [];
  return NextResponse.json({
    reasons: CANCEL_REASONS.map((r) => ({ id: r.id, label: r.label })),
    ...(found.length ? { weather: `${dayDe(found[0].tag)}: ${found[0].text}${site?.city ? ` in ${site.city}` : ""}.`, pick: "unwetter" } : {}),
  });
}

export async function POST(req: Request) {
  const l = await lead();
  if ("error" in l) return l.error;
  const { me, company } = l;
  const body = await req.json().catch(() => ({}));
  const items = (Array.isArray(body.items) ? body.items : [])
    .map((x: { entryId?: unknown; email?: unknown }) => ({ entryId: typeof x?.entryId === "string" ? x.entryId : "", email: typeof x?.email === "string" ? x.email.toLowerCase() : "" }))
    .filter((x: { entryId: string; email: string }) => x.entryId && x.email);
  if (!items.length) return fail("Welcher Einsatz soll ausfallen?");
  if (items.length > 40) return fail("Höchstens 40 Einsätze auf einmal.");
  const done = await cancelEntries({ company, by: { email: me.email, name: me.name }, items, reason: isCancelReason(body.reason) ? body.reason : undefined, note: typeof body.note === "string" ? body.note : undefined });
  if (!done.cancelled.length) return fail(done.failed[0] || "Diesen Einsatz gibt es nicht mehr.", 404);
  return NextResponse.json({ ok: true, cancelled: done.cancelled.length, told: done.told.length, failed: done.failed, items: done.cancelled });
}
