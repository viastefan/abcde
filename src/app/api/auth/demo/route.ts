import { after, NextResponse } from "next/server";
import { createSessionToken, findUser, sessionCookieHeader } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { claimDemoRoom, ensureDemoData, ensureDemoFree, healDemoCrew, prepareDemoRoom } from "@/lib/demo";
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
  // Einen eigenen Raum frisch zu füllen kann lange dauern (viele Zugriffe auf die Ablage, vor
  // allem aus fernen Regionen). Früher lief die Anfrage dann nach 60 Sekunden in den Abbruch und
  // die App zeigte „Keine Verbindung“. Jetzt: höchstens 22 Sekunden warten, sonst geht es in den
  // gemeinsamen Raum; der eigene Raum wird im Hintergrund fertig gefüllt.
  const own = (async () => {
    const r = have || ((await rateLimitOk(`demo:${clientIp(req)}`, 12, 60 * 60_000)) ? await claimDemoRoom() : "");
    return { r, ...(await ensureDemoData(r)) };
  })();
  const late = new Promise<null>((done) => setTimeout(() => done(null), 22_000));
  let got = await Promise.race([own, late]);
  if (!got) {
    after(() => own.catch(() => undefined));
    got = { r: "", ...(await ensureDemoData("")) };
  }
  const { r: room, admin, worker } = got;
  const user = body?.as === "worker" ? worker : body?.as === "free" ? await ensureDemoFree(room) : admin;
  // Gerade erst angelegte Konten sind in der Ablage erst nach einem Moment überall lesbar.
  // Und sie müssen schon zur Firma des Raums gehören (22.12.2026): nach dem Neu-Füllen eines abgelaufenen Raums
  // lieferte die Ablage für Sekunden noch das alte Konto mit der alten, gelöschten Firma. Die App fragte dann
  // einmal nach der Firma, bekam keine und zeigte „Wie arbeitest du?" statt der Demo (iPhone, Web und Android).
  const want = body?.as === "free" ? "" : user.companyId || (await companyOfUser(user).catch(() => null))?.id || "";
  for (let i = 0; i < 20; i++) {
    const seen = await findUser(user.email).catch(() => null);
    const firm = seen && want ? await companyOfUser(seen).catch(() => null) : null;
    if (seen && (!want || firm?.id === want)) break;
    await new Promise((r) => setTimeout(r, 400));
  }
  if (user === admin) await healDemoCrew(room).catch(() => undefined);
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
