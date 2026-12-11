import { NextResponse } from "next/server";
import { runBackgroundJobs } from "@/lib/jobs";

/**
 * Hintergrund-Job-Endpunkt (Bündel 7) — für Vercel Cron gedacht
 * (vercel.json: alle 15 Minuten). Schutz über CRON_SECRET: Vercel
 * sendet es automatisch als „Authorization: Bearer <CRON_SECRET>",
 * wenn die Env-Variable im Projekt gesetzt ist; alternativ geht der
 * Header x-cron-secret. Ohne gesetztes CRON_SECRET antwortet der
 * Endpunkt ehrlich mit 503 statt offen zu laufen.
 */
function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const auth = req.headers.get("authorization") || "";
  if (auth === `Bearer ${secret}`) return true;
  return req.headers.get("x-cron-secret") === secret;
}

async function handle(req: Request) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json(
      { error: "CRON_SECRET ist nicht gesetzt — Hintergrund-Jobs sind nicht eingerichtet." },
      { status: 503 },
    );
  }
  if (!authorized(req)) {
    return NextResponse.json({ error: "Nicht berechtigt." }, { status: 401 });
  }
  const report = await runBackgroundJobs();
  return NextResponse.json({ ok: report.errors.length === 0, report });
}

export const GET = handle;
export const POST = handle;
