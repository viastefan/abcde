import { logged, von } from "@/lib/logged";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf } from "@/lib/company";
import { SERVICES, type ServiceId } from "@/lib/onsite-data";
import { berlinDateStr } from "@/lib/planist";
import { companyDue, setService } from "@/lib/service-scan";
import { currentUser } from "@/lib/session";

/** Wiederkehrende Reinigungen: GET was wann dran ist, POST erledigt (date) oder später (days). Nur die Leitung. */
async function lead() {
  const session = await currentUser();
  const me = session ? await findUser(session.email) : null;
  const company = me ? await adminCompanyOf(me) : null;
  return me && company ? { me, company } : null;
}
export async function GET() {
  const who = await lead();
  if (!who) return NextResponse.json({ error: "Nur für die Leitung." }, { status: 403 });
  return NextResponse.json({ today: berlinDateStr(new Date()), due: await companyDue(who.company) });
}
async function runPost(req: Request) {
  const who = await lead();
  if (!who) return NextResponse.json({ error: "Nur für die Leitung." }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const service = SERVICES.find((s) => s.id === b.service)?.id as ServiceId | undefined;
  const today = berlinDateStr(new Date());
  const day = /^\d{4}-\d{2}-\d{2}$/.test(String(b.date)) ? String(b.date) : "";
  if (!service || (b.action === "done" && (!day || day > today))) return NextResponse.json({ error: "Wähle den Tag, an dem zuletzt gereinigt wurde." }, { status: 400 });
  const later = berlinDateStr(new Date(Date.now() + Math.min(90, Math.max(1, Number(b.days) || 7)) * 86_400_000));
  const ok = await setService(who.company, String(b.site || ""), service, b.action === "done" ? { lastDone: day, snooze: undefined } : { snooze: later }, who.me.name);
  if (!ok) return NextResponse.json({ error: "Objekt nicht gefunden." }, { status: 404 });
  return NextResponse.json({ due: await companyDue(who.company) });
}

export const POST = logged("objekt", runPost, (b) => `Wartung ${b.action === "done" ? "erledigt" : "verschoben"}${von(b.site)}`);
