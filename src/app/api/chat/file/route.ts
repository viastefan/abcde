import { NextResponse } from "next/server";
import { fileData, fileMeta, fileResponse, isId, MAX_PARTS, takePart } from "@/lib/chat-files";
import { chatContext, mayTalk } from "@/lib/chat-people";

export const maxDuration = 60;

/** Ein Stück einer Datei hochladen (lib/chat-files). Antwort `{ file }` erst nach dem letzten Stück. */
export async function POST(req: Request) {
  const ctx = await chatContext({ clients: true });
  if ("error" in ctx) return ctx.error;
  if (!ctx.company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  const b = await req.json().catch(() => ({}));
  const toEmail = String(b.toEmail || "").toLowerCase();
  const index = Number(b.index), total = Number(b.total);
  if (!isId(b.upload) || !Number.isInteger(index) || !Number.isInteger(total) || total < 1 || index < 0 || index >= total || typeof b.data !== "string" || !b.data)
    return NextResponse.json({ error: "Die Datei kam nicht richtig an." }, { status: 400 });
  if (total > MAX_PARTS) return NextResponse.json({ error: "Die Datei ist zu groß, höchstens 25 MB." }, { status: 413 });
  if (!(await mayTalk(ctx, toEmail))) return NextResponse.json({ error: "Person nicht im Team gefunden." }, { status: 404 });
  try {
    const file = await takePart({ companyId: ctx.company.id, owner: ctx.me.email.toLowerCase(), toEmail, upload: b.upload, index, total, name: b.name, type: b.type, secs: b.secs, data: b.data });
    return NextResponse.json({ ok: true, file });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Das Hochladen hat nicht geklappt." }, { status: 400 });
  }
}

/** Anhang öffnen: nur wer im Gespräch ist. */
export async function GET(req: Request) {
  const ctx = await chatContext({ clients: true });
  if ("error" in ctx) return ctx.error;
  const q = new URL(req.url).searchParams;
  const id = q.get("id");
  const m = ctx.company && isId(id) ? await fileMeta(ctx.company.id, id) : null;
  const mine = ctx.me.email.toLowerCase();
  if (!m || !(m.owner === mine || m.toEmail === mine || (m.toEmail.startsWith("room:") && (await mayTalk(ctx, m.toEmail)))))
    return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
  const data = await fileData(m);
  if (!data) return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
  return fileResponse(m, data, q.get("save") === "1");
}
