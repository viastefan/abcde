import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { readPulse } from "@/lib/pulse";
import { currentUser } from "@/lib/session";

/** Stand der Firma als eine Zahl. Bleibt bewusst winzig, weil sie ständig gefragt wird (lib/pulse). */
const known = new Map<string, { id: string; until: number }>();

export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const key = user.email.toLowerCase();
  let hit = known.get(key);
  if (!hit || hit.until < Date.now()) {
    const me = await findUser(key);
    hit = { id: (me && (await companyOfUser(me))?.id) || "", until: Date.now() + 60_000 };
    if (known.size > 500) known.clear();
    known.set(key, hit);
  }
  return NextResponse.json({ v: hit.id ? await readPulse(hit.id) : 0 }, { headers: { "Cache-Control": "no-store" } });
}
