import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers, companyOfUser } from "@/lib/company";
import { readPulse } from "@/lib/pulse";
import { currentUser } from "@/lib/session";
import { shiftsAt } from "@/lib/workdata";

/** Stand der Firma als eine Zahl. Bleibt bewusst winzig, weil sie ständig gefragt wird (lib/pulse). */
const known = new Map<string, { id: string; until: number }>();

export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const key = user.email.toLowerCase();
  // Wer arbeitet gerade? Nur die Leitung der eigenen Firma, nur laufende Schichten, sonst nichts.
  if (new URL(req.url).searchParams.get("who") === "1") {
    const me = await findUser(key);
    const company = me && user.role === "lead" ? await adminCompanyOf(me) : null;
    if (!company) return NextResponse.json({ working: [] }, { headers: { "Cache-Control": "no-store" } });
    const mails = [...new Set([company.ownerEmail, ...(await companyMembers(company.id)).map((m) => m.email)].map((m) => m.toLowerCase()))];
    const now = await Promise.all(
      mails.map(async (email) => {
        const s = (await shiftsAt(company.id, email)).find((x) => x.status === "running" || x.status === "paused");
        return s ? { email, site: s.label || "", since: s.startAt, paused: s.status === "paused" } : null;
      }),
    );
    return NextResponse.json({ working: now.filter(Boolean) }, { headers: { "Cache-Control": "no-store" } });
  }
  let hit = known.get(key);
  if (!hit || hit.until < Date.now()) {
    const me = await findUser(key);
    hit = { id: (me && (await companyOfUser(me))?.id) || "", until: Date.now() + 60_000 };
    if (known.size > 500) known.clear();
    known.set(key, hit);
  }
  return NextResponse.json({ v: hit.id ? await readPulse(hit.id) : 0 }, { headers: { "Cache-Control": "no-store" } });
}
