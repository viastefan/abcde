import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { ausfallDecide, ausfallList } from "@/lib/ausfall-do";
import { coverChoices } from "@/lib/autopilot";
import { companyOfUser, leadsCompany } from "@/lib/company";
import { addDays } from "@/lib/assignment";
import { berlinDateStr } from "@/lib/planist";
import { currentUser } from "@/lib/session";
import { readEntry } from "@/lib/shift-request";
import type { Company, StoredUser } from "@/lib/types";
import { belongsTo } from "@/lib/workdata";

/**
 * Nicht angetreten (lib/ausfall): rot ohne Absage, gelb mit Ansage.
 *   GET ?from&to            { lead, items, open }   Leitung: alle, sonst nur die eigenen (sonst: sieben Tage zurück, 45 voraus)
 *   GET ?ersatz=ID&email=   { people }              wer einspringen könnte (nur Leitung)
 *   PATCH { id, email, decision, comesAt?, to?, note? }
 *        Leitung: kommt | ersatz | entschuldigt | unentschuldigt | offen (Entscheidung zurücknehmen)
 *        Person selbst: nur „kommt" mit Uhrzeit
 */
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const low = (s: unknown) => String(s || "").trim().toLowerCase();

async function context(): Promise<{ res: NextResponse } | { res?: undefined; me: StoredUser; company: Company; lead: boolean }> {
  const session = await currentUser();
  if (!session) return { res: json({ error: "Bitte melde dich neu an." }, 401) };
  const me = await findUser(session.email);
  const company = me ? await companyOfUser(me) : null;
  if (!me || !company) return { res: json({ error: "Du gehörst noch zu keiner Firma." }, 400) };
  // Auftraggeber sehen das Team nicht.
  if (me.memberRole === "client") return { res: json({ error: "Das darf nur das Team." }, 403) };
  return { me, company, lead: leadsCompany(me, company) };
}

export async function GET(req: Request) {
  const c = await context();
  if (c.res) return c.res;
  const { me, company, lead } = c;
  const q = new URL(req.url).searchParams;

  const cover = q.get("ersatz");
  if (cover) {
    if (!lead) return json({ error: "Das darf nur die Leitung." }, 403);
    const found = await readEntry(low(q.get("email")), cover);
    if (!found || !(await belongsTo(company.id, found.person.email, found.entry))) return json({ error: "Diesen Einsatz gibt es nicht mehr." }, 404);
    return json({ people: await coverChoices(company, found.entry, found.person.email) });
  }

  const today = berlinDateStr(new Date());
  const from = DATE.test(q.get("from") || "") ? q.get("from")! : addDays(today, -7);
  const to = DATE.test(q.get("to") || "") ? q.get("to")! : addDays(today, 45);
  if (to < from || addDays(from, 62) < to) return json({ error: "Bitte wähle einen gültigen Zeitraum (höchstens 62 Tage)." }, 400);

  const list = await ausfallList(me, company, lead, from, to);
  return json({ lead, today, items: list, open: list.filter((i) => i.open).length });
}

export async function PATCH(req: Request) {
  const c = await context();
  if (c.res) return c.res;
  const { me, company, lead } = c;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const r = await ausfallDecide(me, company, lead, b);
  return json(r.body, r.status);
}
