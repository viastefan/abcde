import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyOfUser } from "@/lib/company";
import { payrollMonth } from "@/lib/payroll";
import { currentUser } from "@/lib/session";
import { lastMonths } from "@/lib/wages";

/**
 * Verdienst des laufenden Monats fürs Dashboard (14.12.2026).
 * Leitung: alle Personen der Firma mit Aufschlüsselung (Grundlohn,
 * Nacht-, Sonntags- und Feiertagszuschlag). Alle anderen: nur die eigene
 * Zeile. Gerechnet wird wie im Lohn-Export: nur freigegebene Schichten.
 */
export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ rows: [], month: lastMonths(1)[0], role: "member" });
  const admin = await adminCompanyOf(me);
  const month = lastMonths(1)[0];
  const { rows, settings } = await payrollMonth(admin || company, me, month);
  const pick = admin ? rows : rows.filter((r) => r.email.toLowerCase() === me.email.toLowerCase());
  return NextResponse.json({
    role: admin ? "lead" : "member",
    month,
    settings: { nightPct: settings.nightPct, sundayPct: settings.sundayPct, holidayPct: settings.holidayPct, nightFrom: settings.nightFrom, nightTo: settings.nightTo },
    rows: pick.map((r) => ({
      email: r.email,
      name: r.name,
      hourlyRate: r.hourlyRate ?? null,
      minutes: r.totalMinutes,
      nightMinutes: r.nightMinutes,
      sundayMinutes: r.sundayMinutes,
      holidayMinutes: r.holidayMinutes,
      baseAmount: r.baseAmount ?? null,
      nightAmount: r.nightAmount ?? null,
      sundayAmount: r.sundayAmount ?? null,
      holidayAmount: r.holidayAmount ?? null,
      totalAmount: r.totalAmount ?? null,
      shiftsApproved: r.shiftsApproved,
      shiftsOpen: r.shiftsOpen,
    })),
  });
}
