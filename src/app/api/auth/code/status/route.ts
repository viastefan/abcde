import { NextResponse } from "next/server";
import { codeMailState } from "@/lib/otp";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";

/**
 * Kam die Mail mit dem Anmelde-Code an? (A3, Stefan, 28.12.2026, 17:38: „Ich kriege hier keine Mails mehr", die Adresse war vertippt.)
 * Die Code-Seite fragt höchstens dreimal, nie in einer Schleife. Antwort nur mit dem `ticket` aus der Anforderung des Codes; ob es
 * zur Adresse ein Konto gibt, verrät sie nie.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  const ticket = String(body.ticket || "");
  if (!email || email.length > 254 || !/^[0-9a-f-]{36}$/.test(ticket) || !(await rateLimitOk(`otp-status:${clientIp(req)}`, 40, 10 * 60_000))) {
    return NextResponse.json({ state: "unbekannt" });
  }
  return NextResponse.json({ state: await codeMailState(email, ticket) }, { headers: { "Cache-Control": "no-store" } });
}
