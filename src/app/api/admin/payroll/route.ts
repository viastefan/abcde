import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { teamMonthStats, validMonth } from "@/lib/teamstats";

function hours(minutes: number): string {
  return (minutes / 60).toFixed(2).replace(".", ",");
}

/**
 * Lohn-Vorbereitung als CSV: je Mitarbeiter die Monats-Summen für die
 * Lohnabrechnung (Stunden, Pausen, Urlaubs-/Kranktage). Ehrlich eine
 * Vorbereitung zum Weitergeben — kein DATEV-Originalformat.
 */
export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  if (me.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
  const month = validMonth(new URL(req.url).searchParams.get("month"));
  if (!month) return NextResponse.json({ error: "Monat als YYYY-MM angeben." }, { status: 400 });

  const { rows } = await teamMonthStats(company, me, month);
  const header = [
    "Mitarbeiter",
    "E-Mail",
    "Arbeitstage",
    "Netto-Stunden",
    "Freigegebene Stunden",
    "Offene Schichten",
    "Pausen-Stunden",
    "Fahrzeit-Stunden",
    "Geplante Stunden",
    "Urlaubstage (genehmigt)",
    "Kranktage (genehmigt)",
    "Sonstige Abwesenheitstage",
  ].join(";");
  const lines = rows.map((r) =>
    [
      r.name,
      r.email,
      String(r.workDays),
      hours(r.workedMinutes),
      hours(r.approvedMinutes),
      String(r.openShifts),
      hours(r.breakMinutes),
      hours(r.driveMinutes),
      hours(r.plannedMinutes),
      String(r.vacationDays),
      String(r.sickDays),
      String(r.otherDays),
    ].join(";"),
  );
  const csv = "﻿" + [header, ...lines].join("\r\n") + "\r\n";
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="lohn-vorbereitung-${month}.csv"`,
    },
  });
}
