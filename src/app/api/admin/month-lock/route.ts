import { logged, txt } from "@/lib/logged";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { planningSettings } from "@/lib/assignment";
import { companyMembers, companyOfOwner , adminCompanyOf } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { isMonthLocked, listLocks, lockMonth, reopenMonth } from "@/lib/terms";

/**
 * Monatsabschluss (Integrationsplan Phase 5): Monat sperren
 * (Stand wird eingefroren, Vormonate per Kaskade mitgesperrt) oder
 * wieder öffnen (hebt Folgemonate mit auf, Historie bleibt).
 */
async function adminCompany() {
  const session = await currentUser();
  if (!session) return { error: "Bitte melde dich neu an.", status: 401 } as const;
  const me = await findUser(session.email);
  if (!me || me.role !== "lead") return { error: "Das darf nur die Leitung.", status: 403 } as const;
  const company = await adminCompanyOf(me);
  if (!company) return { error: "Du bist noch in keiner Firma.", status: 404 } as const;
  return { me, company } as const;
}

export async function GET(req: Request) {
  const ctx = await adminCompany();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const month = new URL(req.url).searchParams.get("month") || "";
  const locks = await listLocks(ctx.company.id);
  return NextResponse.json({
    locks: locks.filter((l) => !l.month.startsWith("historie-") && !l.month.startsWith("offen-")),
    locked: /^\d{4}-\d{2}$/.test(month) ? await isMonthLocked(ctx.company.id, month) : false,
  });
}

async function runPost(req: Request) {
  const ctx = await adminCompany();
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  const body = await req.json().catch(() => ({}));
  const month = String(body.month || "");
  if (!/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: "Monat fehlt (YYYY-MM)." }, { status: 400 });
  }
  if (body.action === "reopen") {
    await reopenMonth({
      companyId: ctx.company.id,
      month,
      reopenedBy: ctx.me.email,
      reason: typeof body.reason === "string" ? body.reason.slice(0, 200) : undefined,
    });
    return NextResponse.json({ ok: true });
  }
  const members = await companyMembers(ctx.company.id);
  const users = [ctx.me, ...members.filter((m) => m.email.toLowerCase() !== ctx.me.email.toLowerCase())];
  const lock = await lockMonth({
    companyId: ctx.company.id,
    month,
    lockedBy: ctx.me.email,
    users,
    settings: planningSettings(ctx.company),
  });
  return NextResponse.json({ lock });
}

export const POST = logged("zeiten", runPost, (b) => `Monat ${txt(b.month)} ${b.action === "reopen" ? "wieder geöffnet" : "abgeschlossen"}`);
