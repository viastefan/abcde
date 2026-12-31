/** Das eigene Archiv: Kontonummer, Abrufcode, an und aus. GET zeigt den Stand, POST { action: "on" | "off" | "new" }. Siehe `lib/archiv.ts`. */
import { NextResponse } from "next/server";
import { archivFor, codeOf, saveArchiv, showCode, showNumber, type Archiv } from "@/lib/archiv";
import { recordAudit } from "@/lib/audit";
import { currentUser } from "@/lib/session";
import { SITE_URL } from "@/lib/siteurl";

const view = (a: Archiv) => {
  const code = a.on ? codeOf(a) : "";
  return {
    number: showNumber(a.number), on: a.on, lastAt: a.lastAt, opens: a.opens || 0,
    // Hinter der Raute: der Code steht damit in keinem Server-Protokoll.
    ...(code ? { code: showCode(code), url: `${SITE_URL}/archiv#${a.number}.${code}` } : {}),
  };
};

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  return NextResponse.json(view(await archivFor(user.email)), { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const { action } = await req.json().catch(() => ({ action: "" }));
  const a = await archivFor(user.email);
  if (action === "on") a.on = true;
  else if (action === "off") { a.on = false; a.rev += 1; }
  else if (action === "new") { a.on = true; a.rev += 1; }
  else return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
  await saveArchiv(a);
  const summary = action === "on" ? "Archiv-Abruf eingeschaltet" : action === "off" ? "Archiv-Abruf ausgeschaltet" : "Neuer Archiv-Code";
  await recordAudit({ actorEmail: user.email, actorName: user.name || user.email, targetEmail: user.email, action: "archive.access", summary }).catch(() => undefined);
  return NextResponse.json(view(a), { headers: { "Cache-Control": "no-store" } });
}
