import { NextResponse } from "next/server";
import { currentUser } from "@/lib/session";
import { findUser } from "@/lib/auth";
import { buildDailyReport } from "@/lib/daily-report";

/** Gesprochener Tagesbericht: Text aus den echten Tagesdaten der
 *  eigenen Sitzung (Rolle entscheidet über den Team-Teil). */
export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht angemeldet." }, { status: 401 });
  const user = await findUser(session.email);
  if (!user) return NextResponse.json({ error: "Konto nicht gefunden." }, { status: 404 });
  const report = await buildDailyReport(user);
  return NextResponse.json(report);
}
