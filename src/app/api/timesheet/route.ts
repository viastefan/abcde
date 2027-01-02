import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyById, companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { berlinDateStr } from "@/lib/planist";
import { logShiftEvent } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { getJson, updateJson } from "@/lib/store";
import { dayRows, rangeRows, shiftEvents, shiftPath } from "@/lib/timesheet";
import type { Shift } from "@/lib/types";
import { reportSource } from "@/lib/shift-check-load";
import { reportLines } from "@/lib/shift-check-report";
import { belongsTo, entriesAt, shiftsAt } from "@/lib/workdata";

/**
 * Stundenzettel: GET ?day= die Schichten eines Tages (Leitung: alle mit Lohn,
 * Team: eigene) · GET ?shift=&email=[&check=1][&row=1] Verlauf einer Schicht, auf Wunsch mit Prüfung und der Zeile des Tages · POST round/unround
 * rundet auf die volle Stunde auf (Leitung, vor der Freigabe).
 */
async function who() {
  const session = await currentUser();
  const me = session ? await findUser(session.email) : null;
  return me ? { me, lead: await adminCompanyOf(me) } : null;
}
export async function GET(req: Request) {
  const w = await who();
  if (!w) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const mine = w.me.email.toLowerCase();
  const id = q.get("shift") || "";
  if (id) {
    const email = (q.get("email") || mine).toLowerCase();
    const shift = /^[\w-]{1,80}$/.test(id) ? await getJson<Shift>(shiftPath(email, id)) : null;
    if (!shift || (email !== mine && !(w.lead && (await belongsTo(w.lead.id, email, shift))))) return NextResponse.json({ error: "Diese Schicht gibt es nicht." }, { status: 404 });
    const company = email !== mine ? w.lead : shift.companyId ? await companyById(shift.companyId) : await companyOfUser(w.me);
    // ?check=1: dazu die Prüfung, im selben Wortlaut wie bei der Leitung (nur fürs Schicht-Blatt, nicht für jede Zeile).
    let checked = {};
    if (q.get("check") === "1" && company && shift.status === "done") {
      const [report, plan, others] = await Promise.all([reportSource(company), entriesAt(company.id, email), shiftsAt(company.id, email)]);
      const check = report(shift, { plan, others });
      checked = { check, lines: reportLines(check) };
    }
    // ?row=1: dazu die Zeile des Stundenzettels (Plan, Pause, Lohn, Freigabe) für das Blatt des Tages. Nur die eigene, die Leitung auch die ihres Teams.
    let row = {};
    if (q.get("row") === "1" && company) {
      const day = berlinDateStr(shift.startAt);
      const hit = (await dayRows(company, day, email)).find((r) => r.id === shift.id);
      if (hit) row = { row: hit };
    }
    return NextResponse.json({ events: await shiftEvents(company, shift), goodwill: shift.goodwill, label: shift.label, ...checked, ...row });
  }
  const day = /^\d{4}-\d{2}-\d{2}$/.test(q.get("day") || "") ? q.get("day")! : berlinDateStr(new Date());
  const company = w.lead || (await companyOfUser(w.me));
  if (!company) return NextResponse.json({ day, rows: [], lead: false });
  // Woche am Stück (Stundenzettel am Desktop): höchstens 31 Tage.
  const ok = (v: string | null): v is string => /^\d{4}-\d{2}-\d{2}$/.test(v || "");
  const from = q.get("from"), to = q.get("to");
  const only = w.lead && !q.get("mine") ? undefined : mine;
  if (ok(from) && ok(to) && to >= from && Date.parse(to) - Date.parse(from) <= 31 * 86_400_000) return NextResponse.json({ from, to, rows: await rangeRows(company, from, to, only), lead: Boolean(w.lead) });
  const rows = await dayRows(company, day, only);
  return NextResponse.json({ day, rows, lead: Boolean(w.lead), total: rows.reduce((a, r) => a + (r.wage || 0), 0) });
}

export async function POST(req: Request) {
  const w = await who();
  if (!w?.lead) return NextResponse.json({ error: "Das kann nur die Leitung." }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const email = String(b.email || "").toLowerCase();
  const id = String(b.shift || "");
  const cur = /^[\w-]{1,80}$/.test(id) && email ? await getJson<Shift>(shiftPath(email, id)) : null;
  if (!cur || !(await belongsTo(w.lead.id, email, cur))) return NextResponse.json({ error: "Diese Schicht gibt es nicht." }, { status: 404 });
  if (cur.status !== "done") return NextResponse.json({ error: "Die Schicht läuft noch." }, { status: 409 });
  if (cur.approval?.status === "freigegeben") return NextResponse.json({ error: "Schon freigegeben und gesperrt." }, { status: 409 });
  if (b.action !== "unround" || !cur.goodwill) return NextResponse.json({ error: "Aufrunden gibt es nicht mehr." }, { status: 410 });
  const next = await updateJson<Shift>(shiftPath(email, id), (s) => {
    if (!s || s.approval?.status === "freigegeben") return undefined;
    const { goodwill: _old, ...rest } = s;
    void _old;
    return rest;
  });
  if (!next) return NextResponse.json({ error: "Diese Schicht gibt es nicht." }, { status: 404 });
  const text = "Aufrunden zurückgenommen";
  await logShiftEvent({ email: w.me.email, name: w.me.name }, next, "shift.edit", `Kulanz: ${text}`).catch(() => undefined);
  await recordAudit({ actorEmail: w.me.email, actorName: w.me.name, targetEmail: email, action: "time.goodwill", summary: `${next.label || "Schicht"} vom ${berlinDateStr(next.startAt)}: ${text}` });
  return NextResponse.json({ ok: true });
}
