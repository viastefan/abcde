import { after, NextResponse } from "next/server";
import { createSessionToken, findUser, sessionCookieHeader } from "@/lib/auth";
import { claimDemoRoom, ensureDemoData, ensureDemoFree, prepareDemoRoom } from "@/lib/demo";
import { demoRoomOf } from "@/lib/demo-room";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";
import { currentUser } from "@/lib/session";

/**
 * Ausprobieren ohne Konto: { as: "lead" | "worker" | "free" }. Jeder Besucher
 * bekommt seinen eigenen Raum mit Beispiel-Daten (lib/demo-room) und behält ihn
 * beim Wechsel der Rolle, so sieht man beide Seiten derselben Firma. `fresh`
 * nimmt einen neuen Raum. Die Sitzung trägt `demo: true`, nach außen geht nichts.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const me = await currentUser().catch(() => null);
  const have = me?.demo && body?.fresh !== true ? demoRoomOf(me.email) : "";
  // Wer ungewöhnlich oft neu anfängt, landet im gemeinsamen Raum.
  const room = have || ((await rateLimitOk(`demo:${clientIp(req)}`, 12, 60 * 60_000)) ? await claimDemoRoom() : "");
  const { admin, worker } = await ensureDemoData(room);
  const user = body?.as === "worker" ? worker : body?.as === "free" ? await ensureDemoFree(room) : admin;
  // Gerade erst angelegte Konten sind in der Ablage erst nach einem Moment überall lesbar.
  for (let i = 0; i < 12 && !(await findUser(user.email)); i++) await new Promise((r) => setTimeout(r, 400));
  if (!have) after(() => prepareDemoRoom().catch(() => undefined));
  const token = createSessionToken({ id: user.id, email: user.email, name: user.name, role: user.role, epoch: user.sessionEpoch || 0, demo: true });
  return NextResponse.json({ ok: true, demo: true, role: user.role }, { headers: { "Set-Cookie": sessionCookieHeader(token) } });
}

/** Beim Öffnen der Spielwiese: schon einen Raum vorbereiten, damit der Start sofort klappt. */
export async function GET(req: Request) {
  if (await rateLimitOk(`demo-warm:${clientIp(req)}`, 10, 60 * 60_000)) after(() => prepareDemoRoom().catch(() => undefined));
  return NextResponse.json({ ok: true });
}
export const maxDuration = 60;
