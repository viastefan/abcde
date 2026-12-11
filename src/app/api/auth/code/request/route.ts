import { NextResponse } from "next/server";
import { otpDevEcho, requestLoginCode } from "@/lib/otp";
import { clientIp, rateLimitCheck } from "@/lib/ratelimit";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Anmelde-Code anfordern (passwortlos, Stefan 11.12.2026): Antwortet
 * aus Datenschutz-Gründen IMMER allgemein („Code ist unterwegs"),
 * auch wenn die E-Mail kein Konto hat — der Code wird in dem Fall
 * trotzdem erzeugt (Registrierung läuft über denselben Weg), ein
 * Konto entsteht erst beim erfolgreichen Code-Verify mit Namen.
 * Limits: IP (10/10 Min. über lib/ratelimit) + je E-Mail (lib/otp).
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  if (email.length > 254 || !EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "Bitte eine gültige E-Mail-Adresse angeben." }, { status: 400 });
  }
  if (!(await rateLimitCheck(`otp:${clientIp(req)}`, 10, 10 * 60 * 1000))) {
    return NextResponse.json(
      { error: "Zu viele Codes angefordert. Bitte kurz warten." },
      { status: 429 },
    );
  }
  const result = await requestLoginCode(email);
  if (!result.ok) {
    return NextResponse.json(
      {
        error:
          result.reason === "locked"
            ? "Zu viele Fehlversuche — bitte 30 Minuten warten und dann einen neuen Code anfordern."
            : "Es wurden schon mehrere Codes geschickt. Bitte kurz warten.",
      },
      { status: 429 },
    );
  }
  return NextResponse.json({
    ok: true,
    message: "Code ist unterwegs — schau in dein Postfach.",
    ...(otpDevEcho() && result.devCode ? { devCode: result.devCode } : {}),
  });
}
