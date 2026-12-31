import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyMembers, companyOfUser, leadsCompany } from "@/lib/company";
import { cleanFocus, focusOn, listFocus, saveSiteFocus } from "@/lib/focus";
import { recordProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { berlinDay } from "@/lib/wage-terms";

/**
 * Fokus-Regeln (lib/focus): wer an welchen Tagen worauf achtet.
 *   GET ?site=Name&date=YYYY-MM-DD  → { lead, rules, today }
 *        rules: die Leitung sieht alle Regeln (des Objekts), alle anderen nur die, die für sie gelten.
 *        today: was am Tag für mich gilt (ohne site: an allen Objekten).
 *   PUT { site, rules: [{ days, what, who? }] }  nur die Leitung; ersetzt die Regeln dieses Objekts.
 */
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

async function context() {
  const session = await currentUser();
  if (!session) return { res: json({ error: "Bitte melde dich neu an." }, 401) };
  const me = await findUser(session.email);
  const company = me ? await companyOfUser(me) : null;
  if (!me || !company) return { res: json({ error: "Du gehörst noch zu keiner Firma." }, 400) };
  return { me, company, lead: leadsCompany(me, company) };
}

export async function GET(req: Request) {
  const c = await context();
  if (c.res) return c.res;
  const url = new URL(req.url);
  const site = (url.searchParams.get("site") || "").trim();
  const dateParam = url.searchParams.get("date") || "";
  const day = /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : berlinDay();
  const mail = c.me.email.toLowerCase();
  const all = await listFocus(c.company.id);
  const ofSite = site ? all.filter((r) => r.site.trim().toLowerCase() === site.toLowerCase()) : all;
  return json({
    lead: c.lead,
    rules: c.lead ? ofSite : ofSite.filter((r) => !r.who || r.who === mail),
    today: focusOn(all, day, mail, site || undefined),
  });
}

export async function PUT(req: Request) {
  const c = await context();
  if (c.res) return c.res;
  if (!c.lead) return json({ error: "Das darf nur die Leitung." }, 403);
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const name = String(body.site || "").trim();
  const site = (c.company.sites || []).find((s) => s.name.trim().toLowerCase() === name.toLowerCase());
  if (!site) return json({ error: "Dieses Objekt gibt es nicht." }, 404);
  const people = (await companyMembers(c.company.id)).filter((m) => m.memberRole !== "client").map((m) => ({ email: m.email, name: m.name }));
  const rules = await saveSiteFocus(c.company.id, site.name, cleanFocus(body.rules, site.name, people));
  await recordProtocol(c.company.id, { kind: "log", actorEmail: c.me.email, actorName: c.me.name, summary: `Fokus für „${site.name}" geändert: ${rules.length} ${rules.length === 1 ? "Regel" : "Regeln"}` });
  return json({ ok: true, rules });
}
