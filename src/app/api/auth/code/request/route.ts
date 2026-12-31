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
    return NextResponse.json({ error: "Das ist keine gültige E-Mail-Adresse — bitte prüfe die Schreibweise.", reason: "email" }, { status: 400 });
  }
  if (!(await rateLimitCheck(`otp:${clientIp(req)}`, 10, 10 * 60 * 1000))) {
    return NextResponse.json(
      { error: "Gerade wurden sehr viele Codes angefordert — bitte warte ein paar Minuten und versuch es dann noch einmal.", reason: "rate" },
      { status: 429 },
    );
  }
  const result = await requestLoginCode(email);
  if (!result.ok) {
    return NextResponse.json(
      {
        error:
          result.reason === "locked"
            ? "Zu viele Versuche — bitte warte etwa 10 Minuten und fordere dann einen neuen Code an."
            : "Du hast in der letzten Stunde schon 5 Codes bekommen — der neueste gilt noch. Ein weiterer Code ist in spätestens einer Stunde möglich.",
        reason: result.reason,
      },
      { status: 429 },
    );
  }
  return NextResponse.json({
    ok: true,
    message: "Code ist unterwegs — schau in dein Postfach.",
    // Damit fragt die Code-Seite einmal nach, ob die Mail zurückkam (api/auth/code/status).
    ticket: result.ticket,
    ...(otpDevEcho() && result.devCode ? { devCode: result.devCode } : {}),
  });
}
