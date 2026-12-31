import { NextResponse } from "next/server";
import { appleInhalt, kaufEintragen, type AppKauf } from "@/lib/appstore";
import { findUser } from "@/lib/auth";
import { liveSub } from "@/lib/billing";
import { companyOfOwner } from "@/lib/company";
import { currentUser } from "@/lib/session";

/** Kauf aus dem App Store: die App schickt den von Apple unterschriebenen Beleg, der Server prüft ihn und schaltet die Firma frei. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (user.role !== "lead" || user.demo) return NextResponse.json({ error: "Das darf nur der Inhaber der Firma." }, { status: 403 });
  const me = await findUser(user.email);
  const company = me ? await companyOfOwner(me.email) : null;
  if (!company) return NextResponse.json({ error: "Tarif und Abrechnung führt nur der Inhaber der Firma." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const kauf = appleInhalt<AppKauf>(body.beleg);
  if (!kauf) return NextResponse.json({ error: "Der Beleg vom App Store ließ sich nicht prüfen. Bitte gleich noch einmal." }, { status: 400 });
  const r = await kaufEintragen(company, kauf);
  if (r.ok) return NextResponse.json({ ok: true, tarif: r.tarif, doppelt: liveSub(company) });
  // Ein alter oder abgelaufener Beleg ist kein Fehler: die App darf ihn abhaken.
  if (r.why === "alt" || r.why === "abgelaufen") return NextResponse.json({ ok: true, tarif: company.tarif || "free", unchanged: true });
  return NextResponse.json({ error: r.why === "fremd" ? "Dieser Kauf gehört zu einer anderen Firma." : "Diesen Tarif kennt Stundello nicht." }, { status: 409 });
}
