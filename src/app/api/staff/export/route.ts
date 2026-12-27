import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { staffCsv } from "@/lib/staff";

/** Lohndaten aller Angestellten als Tabelle fürs Lohnbüro. Nur Leitung, jede Ausgabe steht im Protokoll. */
export async function GET() {
  const session = await currentUser(), me = session ? await findUser(session.email) : null;
  if (!me) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const company = await adminCompanyOf(me);
  if (!company) return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  return new NextResponse(await staffCsv(company, me), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="lohndaten-lohnbuero.csv"', "Cache-Control": "no-store" } });
}
