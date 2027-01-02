import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyOfUser } from "@/lib/company";
import { listBonuses } from "@/lib/game";
import { payrollMonth } from "@/lib/payroll";
import { selfOnly } from "@/lib/self-view";
import { currentUser } from "@/lib/session";
import { lastMonths } from "@/lib/wages";

/**
 * Verdienst des laufenden Monats fürs Dashboard (14.12.2026).
 * Leitung: alle Personen der Firma mit Aufschlüsselung (Grundlohn,
 * Nacht-, Sonntags- und Feiertagszuschlag). Alle anderen: nur die eigene
 * Zeile. Gerechnet wird wie im Lohn-Export: nur freigegebene Schichten.
 * Mit `?mine=1` (Mitarbeitersicht, lib/self-view.ts) bekommt auch die Leitung nur ihre eigene Zeile.
 */
export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ rows: [], month: lastMonths(1)[0], role: "member" });
  const admin = await adminCompanyOf(me);
  const all = Boolean(admin) && !selfOnly(req);
  const month = lastMonths(1)[0];
  const { rows, settings } = await payrollMonth(admin || company, me, month);
  const bonuses = (await listBonuses((admin || company).id)).filter((b) => b.month === month);
  const pick = all ? rows : rows.filter((r) => r.email.toLowerCase() === me.email.toLowerCase());
  return NextResponse.json({
    role: all ? "lead" : "member",
    month,
    settings: { nightPct: settings.nightPct, sundayPct: settings.sundayPct, holidayPct: settings.holidayPct, nightFrom: settings.nightFrom, nightTo: settings.nightTo },
    rows: pick.map((r) => {
      const mine = bonuses.filter((b) => b.userEmail === r.email.toLowerCase());
      const pct = mine.filter((b) => b.kind === "prozent").reduce((t, b) => t + b.value, 0);
      const freeDays = mine.filter((b) => b.kind === "freier-tag").length;
      const bonusAmount = r.totalAmount != null && pct > 0 ? Math.round(r.totalAmount * pct) / 100 : null;
      return {
      email: r.email,
      name: r.name,
      hourlyRate: r.hourlyRate ?? null,
      minutes: r.totalMinutes,
      nightMinutes: r.nightMinutes,
      sundayMinutes: r.sundayMinutes,
      holidayMinutes: r.holidayMinutes,
      baseAmount: r.baseAmount ?? null,
      nightAmount: r.nightAmount ?? null,
      earlyMinutes: r.earlyMinutes ?? 0,
      earlyAmount: r.earlyAmount ?? null,
      sundayAmount: r.sundayAmount ?? null,
      holidayAmount: r.holidayAmount ?? null,
      bonusPct: pct,
      bonusAmount,
      freeDays,
      totalAmount: r.totalAmount != null ? Math.round((r.totalAmount + (bonusAmount ?? 0)) * 100) / 100 : null,
      shiftsApproved: r.shiftsApproved,
      shiftsOpen: r.shiftsOpen,
      };
    }),
  });
}
