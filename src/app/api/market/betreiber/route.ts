import { timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { MarketError, txt } from "@/lib/market";
import { marketReports, takeDown } from "@/lib/market-safety";
import { taxCsv, taxReport } from "@/lib/market-tax";

/**
 * Nur für den Betreiber von Stundello, nie für Firmen: geschützt mit CRON_SECRET (Authorization: Bearer …).
 * GET  ?was=meldungen          offene und erledigte Meldungen
 * GET  ?was=steuer&jahr=2026   Jahresliste nach dem PStTG als CSV
 * POST { id, grund }           Auftrag entfernen, der Betrieb bekommt die Begründung
 */
const allowed = (req: Request) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const a = Buffer.from(req.headers.get("authorization") || ""), b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
};
const no = () => NextResponse.json({ error: "Nicht berechtigt." }, { status: 401 });

export async function GET(req: Request) {
  if (!allowed(req)) return no();
  const q = new URL(req.url).searchParams;
  if (q.get("was") === "steuer") {
    const year = Number(q.get("jahr"));
    if (!Number.isInteger(year) || year < 2026 || year > 2100) return NextResponse.json({ error: "Das Jahr fehlt." }, { status: 400 });
    return new NextResponse(taxCsv(await taxReport(year)), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="marktplatz-steuer-${year}.csv"`, "Cache-Control": "private, no-store" } });
  }
  return NextResponse.json({ reports: await marketReports() }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: Request) {
  if (!allowed(req)) return no();
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  try {
    await takeDown(txt(b.id, 64), txt(b.grund, 500));
    return NextResponse.json({ ok: true });
  } catch (e) {
    if (e instanceof MarketError) return NextResponse.json({ error: e.message }, { status: e.status });
    throw e;
  }
}
