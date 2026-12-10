import { NextResponse } from "next/server";
import { oauthEnabled } from "@/lib/oauth";
import { currentUser } from "@/lib/session";
import { storeStatus } from "@/lib/store";

/**
 * Diagnose-Status — nur für Admins. Zeigt ehrlich, was im Hintergrund
 * läuft (Daten-Modus, eingerichtete Zugänge) — als Booleans/Modi,
 * niemals Schlüsselwerte.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  if (user.role !== "lead") {
    return NextResponse.json({ error: "Nur für Admins." }, { status: 403 });
  }
  const data = storeStatus();
  return NextResponse.json({
    dataBackend: data.backend,
    dataForced: data.forced,
    dataDurable: data.durable,
    blobConfigured: data.blobConfigured,
    authSecretSet: Boolean(process.env.AUTH_SECRET),
    mailConfigured: Boolean(process.env.RESEND_API_KEY),
    oauth: { google: oauthEnabled("google"), apple: oauthEnabled("apple") },
    appUrlSet: Boolean(process.env.NEXT_PUBLIC_APP_URL),
    festagConfigured: Boolean(process.env.FESTAG_API_URL),
  });
}
