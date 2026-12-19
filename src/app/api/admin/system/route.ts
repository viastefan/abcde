import { NextResponse } from "next/server";
import pkg from "../../../../../package.json";
import { authSecretStatus } from "@/lib/auth";
import { lastJobReport } from "@/lib/jobs";
import { mailQueueStats } from "@/lib/mailqueue";
import { oauthEnabled } from "@/lib/oauth";
import { rateLimitMode } from "@/lib/ratelimit";
import { currentUser } from "@/lib/session";
import { storeStatus } from "@/lib/store";

/**
 * Diagnose-Status — nur für Admins. Zeigt ehrlich, was im Hintergrund
 * läuft (Daten-Modus, eingerichtete Zugänge, Backend-Zustand) — als
 * Booleans/Modi/Zähler, niemals Schlüsselwerte.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  if (user.role !== "lead") {
    return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
  }
  const data = storeStatus();
  const secret = authSecretStatus();
  let mailQueue: { pending: number; sent: number; failed: number } | null = null;
  try {
    mailQueue = await mailQueueStats();
  } catch {
    mailQueue = null;
  }
  let lastJobRun: { at: string; ok: boolean; errors: number } | null = null;
  try {
    const report = await lastJobReport();
    if (report) {
      lastJobRun = {
        at: report.at,
        ok: report.errors.length === 0 && report.selfTest.ok,
        errors: report.errors.length,
      };
    }
  } catch {
    lastJobRun = null;
  }
  return NextResponse.json({
    appVersion: pkg.version,
    dataBackend: data.backend,
    dataForced: data.forced,
    dataDurable: data.durable,
    blobConfigured: data.blobConfigured,
    authSecretSet: secret.set,
    authSecretStrong: secret.strong,
    mailConfigured: Boolean(process.env.RESEND_API_KEY),
    mailQueue,
    cronConfigured: Boolean(process.env.CRON_SECRET),
    lastJobRun,
    rateLimit: rateLimitMode(),
    oauth: { google: oauthEnabled("google"), apple: oauthEnabled("apple") },
    appUrlSet: Boolean(process.env.NEXT_PUBLIC_APP_URL),
    festagConfigured: Boolean(process.env.FESTAG_API_URL),
  });
}
