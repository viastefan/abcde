import { NextResponse } from "next/server";
import { listAudit } from "@/lib/audit";
import { currentUser } from "@/lib/session";

/** Audit-Log — nur für Admins: wer hat wann was für wen angelegt? */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  if (user.role !== "lead") {
    return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });
  }
  return NextResponse.json({ entries: await listAudit(60) });
}
