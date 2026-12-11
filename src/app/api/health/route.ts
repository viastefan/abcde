import { NextResponse } from "next/server";
import pkg from "../../../../package.json";
import { lastJobReport } from "@/lib/jobs";
import { mailConfigured, mailQueueStats } from "@/lib/mailqueue";
import { storeStatus } from "@/lib/store";

/**
 * Gesundheits-Endpunkt (Bündel 7) — öffentlich, aber ohne Geheimnisse:
 * nur Version und Betriebs-Modi (Speicher dauerhaft ja/nein, Mail
 * eingerichtet ja/nein, Warteschlange, letzter Hintergrund-Lauf).
 * Für Uptime-Prüfungen und Stefans schnellen Blick, ob alles steht.
 */
export async function GET() {
  const data = storeStatus();
  let queue: { pending: number; sent: number; failed: number } | null = null;
  try {
    queue = await mailQueueStats();
  } catch {
    queue = null;
  }
  let lastJob: { at: string; ok: boolean } | null = null;
  try {
    const report = await lastJobReport();
    if (report) lastJob = { at: report.at, ok: report.errors.length === 0 && report.selfTest.ok };
  } catch {
    lastJob = null;
  }
  return NextResponse.json({
    ok: true,
    app: "schifta",
    version: pkg.version,
    time: new Date().toISOString(),
    data: { backend: data.backend, durable: data.durable },
    mail: { configured: mailConfigured(), queue },
    jobs: { lastRun: lastJob },
  });
}
