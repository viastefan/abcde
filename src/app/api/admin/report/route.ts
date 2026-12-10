import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { teamMonthStats, validMonth } from "@/lib/teamstats";

/** Team-Auswertung eines Monats: Soll/Ist, Abwesenheitstage, offene Rechnungen. */
export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 });
  if (me.role !== "lead") return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
  const month = validMonth(new URL(req.url).searchParams.get("month"));
  if (!month) return NextResponse.json({ error: "Monat als YYYY-MM angeben." }, { status: 400 });
  const stats = await teamMonthStats(company, me, month);
  const totals = stats.rows.reduce(
    (acc, r) => ({
      plannedMinutes: acc.plannedMinutes + r.plannedMinutes,
      workedMinutes: acc.workedMinutes + r.workedMinutes,
      vacationDays: acc.vacationDays + r.vacationDays,
      sickDays: acc.sickDays + r.sickDays,
    }),
    { plannedMinutes: 0, workedMinutes: 0, vacationDays: 0, sickDays: 0 },
  );
  return NextResponse.json({ month, rows: stats.rows, totals, invoices: stats.invoices });
}
