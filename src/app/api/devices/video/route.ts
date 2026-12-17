import { NextResponse } from "next/server";
import { fileData, fileMeta, isId, MAX_PARTS, takePart } from "@/lib/chat-files";
import { chatContext } from "@/lib/chat-people";

export const maxDuration = 60;

/**
 * Video zu einer Defekt-Meldung oder Besonderheit (Marke `device` bzw. `note`) (Stefan, 17.12.2026, 22:09 Uhr: „Staubsauger geht nicht, direkt ein Video an den
 * Arbeitgeber schicken"). Hochgeladen wird in Stücken wie im Chat (lib/chat-files), gespeichert unter der Marke
 * `device`, damit diese Datei nur hier ausgeliefert wird: an alle im Team der Firma, nicht an Auftraggeber.
 */
const MARKS = ["device", "note"];

const inTeam = (ctx: Awaited<ReturnType<typeof chatContext>>) => "company" in ctx && ctx.company && ctx.people.some((p) => p.email === ctx.me.email.toLowerCase());

export async function POST(req: Request) {
  const ctx = await chatContext();
  if ("error" in ctx) return ctx.error;
  if (!inTeam(ctx) || !ctx.company) return NextResponse.json({ error: "Das meldet das Team." }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const index = Number(b.index), total = Number(b.total);
  if (!isId(b.upload) || !Number.isInteger(index) || !Number.isInteger(total) || total < 1 || index < 0 || index >= total || typeof b.data !== "string" || !b.data)
    return NextResponse.json({ error: "Das Video kam nicht richtig an. Bitte noch einmal versuchen." }, { status: 400 });
  if (total > MAX_PARTS) return NextResponse.json({ error: "Das Video ist zu lang. Bitte höchstens 30 Sekunden filmen." }, { status: 413 });
  if (typeof b.type !== "string" || !b.type.startsWith("video/")) return NextResponse.json({ error: "Das ist kein Video." }, { status: 400 });
  try {
    const file = await takePart({ companyId: ctx.company.id, owner: ctx.me.email.toLowerCase(), toEmail: MARKS.includes(b.mark) ? b.mark : "device", upload: b.upload, index, total, name: b.name, type: b.type, data: b.data });
    return NextResponse.json({ ok: true, file });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Das Hochladen hat nicht geklappt." }, { status: 400 });
  }
}

/** Abspielen: jede Person im Team der Firma, nur Dateien, die als Defekt-Video hochgeladen wurden. */
export async function GET(req: Request) {
  const ctx = await chatContext();
  if ("error" in ctx) return ctx.error;
  if (!inTeam(ctx) || !ctx.company) return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
  const id = new URL(req.url).searchParams.get("id");
  const m = isId(id) ? await fileMeta(ctx.company.id, id) : null;
  if (!m || !MARKS.includes(m.toEmail)) return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
  const data = await fileData(m);
  if (!data) return NextResponse.json({ error: "Nicht gefunden." }, { status: 404 });
  // Safari und iPhone spielen Video nur mit Bereichsanfragen (Range) ab.
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") || "");
  const headers = { "Content-Type": m.type, "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox" };
  if (range && (range[1] || range[2])) {
    const size = data.length;
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start); end = Math.min(size - 1, end);
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    return new Response(new Uint8Array(data.subarray(start, end + 1)), { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  }
  return new Response(new Uint8Array(data), { headers: { ...headers, "Content-Length": String(data.length) } });
}
