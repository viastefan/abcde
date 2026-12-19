import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { digestHtml, draft, listSubscribers, sendDigest, sendTest } from "@/lib/newsletter";

/**
 * Newsletter verwalten (nur Stundello-Team, Adressen aus SCHIFTA_LEADS_TO).
 * GET: Zahlen und Entwurf mit Vorschau. POST { action: "test" }: Probe an dich.
 * POST { action: "send", draftId }: Versand an alle bestätigten Adressen, einmal je Entwurf.
 */
async function team() {
  const user = await currentUser();
  if (!user) return null;
  const list = (process.env.SCHIFTA_LEADS_TO || "").split(",").map((m) => m.trim().toLowerCase()).filter(Boolean);
  return list.includes(user.email.toLowerCase()) ? user : null;
}

export async function GET() {
  if (!(await team())) return NextResponse.json({ error: "Kein Zugriff." }, { status: 403 });
  const [d, subs] = await Promise.all([draft(), listSubscribers()]);
  const n = (s: string) => subs.filter((x) => x.status === s).length;
  return NextResponse.json({
    subscribers: { active: n("active"), pending: n("pending"), unsubscribed: n("unsubscribed") },
    draft: { id: d.id, subject: d.subject, alreadySent: d.alreadySent, articles: d.articles.map((a) => ({ slug: a.slug, title: a.title })), html: digestHtml(d.articles, "#") },
  });
}

export async function POST(req: Request) {
  const user = await team();
  if (!user) return NextResponse.json({ error: "Kein Zugriff." }, { status: 403 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    if (b.action === "test") return NextResponse.json(await sendTest(user.email));
    if (b.action === "send" && typeof b.draftId === "string") return NextResponse.json(await sendDigest(b.draftId));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Fehler" }, { status: 409 });
  }
  return NextResponse.json({ error: "Unbekannte Aktion." }, { status: 400 });
}
