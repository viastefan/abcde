import { NextResponse } from "next/server";
import { ROOM } from "@/lib/chat";
import { chatContext, mayTalk, partner } from "@/lib/chat-people";
import { acceptRules, chatSettings, decideReport, reportMessage, reportsFor, setBlocked } from "@/lib/chat-safety";
import { adminCompanyOf, companyMembers } from "@/lib/company";

/** Blockieren, melden, Chat-Regeln (lib/chat-safety). Meldungen sieht nur die Leitung, nie die über sich selbst. */
export async function GET() {
  const ctx = await chatContext({ clients: true });
  if ("error" in ctx) return ctx.error;
  if (!ctx.company) return NextResponse.json({ blocked: [], rules: true, reports: [] });
  const s = await chatSettings(ctx.company.id, ctx.me.email);
  const lead = await adminCompanyOf(ctx.me);
  return NextResponse.json({
    blocked: s.blocked.map((email) => ({ email, name: ctx.people.find((p) => p.email === email)?.name || email })),
    rules: Boolean(s.rulesAt),
    reports: lead ? (await reportsFor(lead.id, ctx.me.email)).map(({ companyId: _c, convoKey: _k, ...r }) => { void _c; void _k; return r; }) : [],
  });
}

export async function POST(req: Request) {
  const ctx = await chatContext({ clients: true });
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const s = (v: unknown) => (typeof v === "string" ? v : "");
  try {
    if (b.action === "rules") {
      await acceptRules(company.id, me.email);
      return NextResponse.json({ ok: true });
    }
    if (b.action === "block" || b.action === "unblock") {
      const other = s(b.email).toLowerCase();
      // Freigeben geht immer, blockieren nur Leute aus dem eigenen Team.
      if (b.action === "block" && !partner(ctx, other)) return NextResponse.json({ error: "Person nicht im Team gefunden." }, { status: 404 });
      return NextResponse.json({ ok: true, blocked: await setBlocked(company.id, me.email, other, b.action === "block") });
    }
    if (b.action === "report") {
      const target = s(b.with);
      if (!(await mayTalk(ctx, target.startsWith(ROOM) ? target : target.toLowerCase()))) return NextResponse.json({ error: "Dieses Gespräch gibt es nicht." }, { status: 404 });
      const leads = [company.ownerEmail, ...(await companyMembers(company.id)).filter((m) => m.memberRole === "admin").map((m) => m.email)];
      const r = await reportMessage(company, me, leads, { with: target, messageId: s(b.messageId), reason: s(b.reason), note: s(b.note) });
      return NextResponse.json({ ok: true, support: Boolean(r.support) });
    }
    if (b.action === "decide") {
      const lead = await adminCompanyOf(me);
      if (!lead) return NextResponse.json({ error: "Das entscheidet die Leitung." }, { status: 403 });
      await decideReport(lead.id, ctx.people.map((p) => p.email), me, s(b.id), b.remove === true);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Das hat nicht geklappt." }, { status: 400 });
  }
}
