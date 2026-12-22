/**
 * Einladungs-Code pruefen (Website-Kopf, Stefan 16.12.2026): gibt nur zurueck, ob es den Code
 * gibt und wie die Firma heisst. Keine Mitglieder, keine Mailadressen.
 */
import { NextResponse } from "next/server";
import { companyByInviteCode } from "@/lib/company";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  // Sicherheits-Fix (22.12.2026): ohne Bremse ließen sich Einladungs-Codes durchprobieren (wer einen trifft, kann der Firma beitreten).
  // Jetzt höchstens 12 Versuche in 10 Minuten je Adresse; darüber gibt es keine Auskunft mehr.
  if (!(await rateLimitOk(`code-check:${clientIp(req)}`, 12, 10 * 60_000))) {
    return NextResponse.json({ valid: false, error: "Zu viele Versuche. Bitte warte ein paar Minuten." }, { status: 429 });
  }
  const code = (new URL(req.url).searchParams.get("code") || "").trim().toUpperCase();
  if (code.length < 4 || code.length > 16 || !/^[A-Z0-9]+$/.test(code)) return NextResponse.json({ valid: false });
  const c = await companyByInviteCode(code).catch(() => null);
  return NextResponse.json(c ? { valid: true, company: c.name } : { valid: false });
}
