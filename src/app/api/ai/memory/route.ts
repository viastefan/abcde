/**
 * Nellos Gedächtnis ansehen, ergänzen und löschen (D2, 31.12.2026). Jede Person nur ihr eigenes, auch die Leitung sieht kein fremdes.
 * Regeln und Sätze: `lib/nello-memory`.
 */
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { getServerLang } from "@/lib/i18n/server";
import { addMemo, dropMemo, dropMemory, listMemos, memorySay, MEMO_MAX } from "@/lib/nello-memory";
import { currentUser } from "@/lib/session";

export const dynamic = "force-dynamic";

async function who() {
  const session = await currentUser();
  if (!session) return { stop: NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 }) };
  const me = await findUser(session.email);
  if (!me) return { stop: NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 }) };
  return { email: me.email, companyId: (await companyOfUser(me))?.id };
}

/** Alles, was gemerkt ist. `other`: bei einem anderen Arbeitgeber gesagt, hier nutzt Nello es nicht. */
async function book(email: string, companyId: string | undefined) {
  const items = (await listMemos(email)).map((m) => ({ id: m.id, text: m.text, at: m.at, ...(m.companyId !== companyId ? { other: true } : {}) }));
  return { items, max: MEMO_MAX };
}

export async function GET() {
  const w = await who();
  if ("stop" in w) return w.stop;
  return NextResponse.json(await book(w.email, w.companyId), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const w = await who();
  if ("stop" in w) return w.stop;
  const body = (await req.json().catch(() => ({}))) as { action?: unknown; text?: unknown; id?: unknown };
  if (body.action === "add") {
    if (!w.companyId) return NextResponse.json({ error: "Du gehörst noch zu keiner Firma." }, { status: 400 });
    const r = await addMemo(w.email, w.companyId, typeof body.text === "string" ? body.text.slice(0, 600) : "");
    if (!r.ok) return NextResponse.json({ error: memorySay(r.why, await getServerLang()), why: r.why }, { status: 400 });
  } else if (body.action === "delete") {
    // Schon weg ist auch weg: doppeltes Tippen ist kein Fehler.
    await dropMemo(w.email, typeof body.id === "string" ? body.id : "");
  } else if (body.action === "clear") {
    await dropMemory(w.email);
  } else return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
  return NextResponse.json(await book(w.email, w.companyId));
}
