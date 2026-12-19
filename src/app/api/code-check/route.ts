/**
 * Einladungs-Code pruefen (Website-Kopf, Stefan 16.12.2026): gibt nur zurueck, ob es den Code
 * gibt und wie die Firma heisst. Keine Mitglieder, keine Mailadressen.
 */
import { NextResponse } from "next/server";
import { companyByInviteCode } from "@/lib/company";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const code = (new URL(req.url).searchParams.get("code") || "").trim().toUpperCase();
  if (code.length < 4 || code.length > 16 || !/^[A-Z0-9]+$/.test(code)) return NextResponse.json({ valid: false });
  const c = await companyByInviteCode(code).catch(() => null);
  return NextResponse.json(c ? { valid: true, company: c.name } : { valid: false });
}
