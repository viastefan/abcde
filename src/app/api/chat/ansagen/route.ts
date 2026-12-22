import { NextResponse } from "next/server";
import { announcementById, confirmRead, listAnnouncements, readersOf } from "@/lib/announcements";
import { chatContext } from "@/lib/chat-people";
import { isId } from "@/lib/chat-files";

/**
 * Ansagen der Leitung mit Lesebestätigung.
 * GET  → meine Ansagen. Für die Leitung zusätzlich: wer bestätigt hat und wer noch fehlt.
 * POST { id } → ich habe diese Ansage gelesen.
 * Nur Mitglieder der Firma; wer nicht Empfänger und nicht Leitung ist, sieht eine Ansage nicht.
 */
export async function GET() {
  const ctx = await chatContext();
  if ("error" in ctx) return ctx.error;
  const { me, company, people } = ctx;
  if (!company) return NextResponse.json({ lead: false, items: [] });
  const mine = me.email.toLowerCase();
  const lead = me.role === "lead";
  const name = (email: string) => people.find((p) => p.email === email)?.name || email;
  const all = (await listAnnouncements(company.id)).filter((a) => lead || a.to.includes(mine));
  const items = await Promise.all(
    all.map(async (a) => {
      const readers = await readersOf(company.id, a.id);
      const base = { id: a.id, body: a.body, fromName: a.fromName, createdAt: a.createdAt, mine: a.fromEmail === mine, readAt: readers[mine] || null, needsMe: a.to.includes(mine) };
      if (!lead) return base;
      // Nur Empfänger zählen, die noch im Team sind: wer gegangen ist, kann nicht mehr bestätigen.
      const to = a.to.filter((e) => people.some((p) => p.email === e));
      return {
        ...base,
        total: to.length,
        read: to.filter((e) => readers[e]).map((e) => ({ name: name(e), at: readers[e] })),
        open: to.filter((e) => !readers[e]).map((e) => ({ name: name(e) })),
      };
    }),
  );
  return NextResponse.json({ lead, items });
}

export async function POST(req: Request) {
  const ctx = await chatContext();
  if ("error" in ctx) return ctx.error;
  const { me, company } = ctx;
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  const body = await req.json().catch(() => ({}));
  if (!isId(body.id)) return NextResponse.json({ error: "Diese Ansage gibt es nicht." }, { status: 404 });
  const a = await announcementById(company.id, body.id);
  const mine = me.email.toLowerCase();
  if (!a || a.companyId !== company.id || !a.to.includes(mine)) return NextResponse.json({ error: "Diese Ansage gibt es nicht." }, { status: 404 });
  return NextResponse.json({ ok: true, readAt: await confirmRead(company.id, a.id, mine) });
}
