import { NextResponse } from "next/server";
import { announcementById, canRemind, confirmRead, isOver, isPlanned, listAnnouncements, readersOf, remindOpen, removeAnnouncement, sendDue, sentTime } from "@/lib/announcements";
import { publishAnnouncement } from "@/lib/announce-send";
import { recordAudit } from "@/lib/audit";
import { chatContext, roomList } from "@/lib/chat-people";
import { isId } from "@/lib/chat-files";
import { settleNotices } from "@/lib/notify";

/**
 * Ansagen der Leitung mit Lesebestätigung.
 * GET  → meine Ansagen. Für die Leitung zusätzlich: geplante, wer bestätigt hat, wer noch fehlt, wie geantwortet wurde.
 * POST { id, choice? }                  → ich habe diese Ansage gelesen (bei einer Frage: meine Antwort).
 * POST { action: "neu", body, title?, important?, sites?, people?, publishAt?, until?, options? } → nur Leitung
 * POST { action: "erinnern" | "zurueckziehen" | "jetzt", id }                                    → nur Leitung
 * Nur Mitglieder der Firma; wer nicht Empfänger und nicht Leitung ist, sieht eine Ansage nicht.
 */
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function GET() {
  const ctx = await chatContext();
  if ("error" in ctx) return ctx.error;
  const { me, company, people } = ctx;
  if (!company) return NextResponse.json({ lead: false, items: [] });
  const mine = me.email.toLowerCase(), day = today();
  const lead = me.role === "lead";
  const name = (email: string) => people.find((p) => p.email === email)?.name || email;
  const list = await listAnnouncements(company.id);
  await sendDue(company.id, list).catch(() => 0);
  const all = list.filter((a) => lead || (a.to.includes(mine) && !isPlanned(a)));
  const items = await Promise.all(
    all.map(async (a) => {
      const { at, votes } = await readersOf(company.id, a.id);
      const base = {
        id: a.id, body: a.body, fromName: a.fromName, createdAt: sentTime(a), mine: a.fromEmail === mine, readAt: at[mine] || null, needsMe: a.to.includes(mine) && !isOver(a, day),
        ...(a.title ? { title: a.title } : {}), ...(a.important ? { important: true } : {}), ...(a.until ? { until: a.until } : {}), ...(isOver(a, day) ? { over: true } : {}),
        ...(a.options ? { options: a.options, myChoice: votes[mine] ?? null } : {}),
      };
      if (!lead) return base;
      // Nur Empfänger zählen, die noch im Team sind: wer gegangen ist, kann nicht mehr bestätigen.
      const to = a.to.filter((e) => people.some((p) => p.email === e));
      return {
        ...base,
        ...(isPlanned(a) ? { publishAt: a.publishAt } : {}),
        audience: a.sites?.length ? a.sites : a.people?.length ? to.map((e) => name(e).split(" ")[0]) : [],
        remind: canRemind(a) && to.some((e) => !at[e]) && !isOver(a, day),
        ...(a.remindedAt ? { remindedAt: a.remindedAt } : {}),
        total: to.length,
        read: to.filter((e) => at[e]).map((e) => ({ name: name(e), email: e, at: at[e], ...(votes[e] !== undefined ? { choice: votes[e] } : {}) })),
        open: to.filter((e) => !at[e]).map((e) => ({ name: name(e), email: e })),
      };
    }),
  );
  // Wen man auswählen kann: Objekte mit den Leuten, die dort mitwirken.
  const rooms = lead ? (await roomList({ people, me, company })).filter((r) => r.site) : [];
  const sites = rooms.map((r) => ({ name: r.site!, count: (r.members || []).filter((m) => m.email !== mine).length })).filter((s) => s.count);
  return NextResponse.json({ lead, items, ...(lead ? { sites, people: people.filter((p) => p.email !== mine).map((p) => ({ name: p.name, email: p.email })) } : {}) });
}

export async function POST(req: Request) {
  const ctx = await chatContext();
  if ("error" in ctx) return ctx.error;
  const { me, company, people } = ctx;
  if (!company) return bad("Du bist noch in keiner Firma.");
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const mine = me.email.toLowerCase(), lead = me.role === "lead", action = String(b.action || "");

  if (action === "neu") {
    if (!lead) return bad("Ansagen schreibt nur die Leitung.", 403);
    const r = await publishAnnouncement({ me, company, people }, b);
    if ("error" in r) return bad(r.error);
    const { a, to } = r;
    return NextResponse.json({ ok: true, id: a.id, recipients: to.length, planned: isPlanned(a) }, { status: 201 });
  }

  if (!isId(b.id)) return bad("Diese Ansage gibt es nicht.", 404);
  const a = await announcementById(company.id, b.id);
  if (!a || a.companyId !== company.id) return bad("Diese Ansage gibt es nicht.", 404);

  if (action) {
    if (!lead) return bad("Das macht nur die Leitung.", 403);
    if (action === "erinnern") {
      const n = await remindOpen(a, (e) => people.some((p) => p.email === e));
      return n ? NextResponse.json({ ok: true, reminded: n }) : bad("Gerade ist niemand zu erinnern. Zwischen zwei Erinnerungen liegen drei Stunden.", 409);
    }
    if (action === "jetzt") {
      if (isPlanned(a)) await sendDue(company.id, [{ ...a, publishAt: new Date(0).toISOString() }]);
      return NextResponse.json({ ok: true });
    }
    if (action === "zurueckziehen") {
      await removeAnnouncement(company.id, a.id);
      await recordAudit({ actorEmail: mine, actorName: me.name, targetEmail: mine, action: "chat.announcement", summary: `Ansage zurückgezogen${a.title ? `: ${a.title}` : ""}.` });
      return NextResponse.json({ ok: true });
    }
    return bad("Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal.");
  }

  if (!a.to.includes(mine) || isPlanned(a)) return bad("Diese Ansage gibt es nicht.", 404);
  const choice = a.options && Number.isInteger(b.choice) && Number(b.choice) >= 0 && Number(b.choice) < a.options.length ? Number(b.choice) : undefined;
  const readAt = await confirmRead(company.id, a.id, mine, choice);
  // Bestätigt: der Hinweis dazu steht nicht länger als neu da.
  await settleNotices(mine, (ref) => ref.type === "announcement" && ref.id === a.id).catch(() => 0);
  return NextResponse.json({ ok: true, readAt });
}
