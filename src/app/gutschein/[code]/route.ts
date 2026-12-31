import { NextResponse } from "next/server";
import { GUTSCHEIN_COOKIE, GUTSCHEIN_TAGE } from "@/lib/gutschein";
import { istStartGutschein, START_GUTSCHEIN } from "@/lib/tarif";

/** Ziel des QR-Codes von /reinigung: Gutschein merken, dann zum Anlegen des Kontos. Ein unbekannter Code führt zu den Preisen. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const gilt = istStartGutschein((await params).code);
  // Der auf /preise gewählte Tarif reist mit.
  const wahl = new URL(req.url).searchParams.get("tarif"), tarif = wahl === "team" || wahl === "ultra" ? `&tarif=${wahl}` : "";
  // Relative Adresse: hinter dem Proxy kennt der Server seine eigene Domain nicht sicher.
  const res = new NextResponse(null, { status: 307, headers: { Location: gilt ? `/register?von=gutschein${tarif}` : "/preise", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  if (gilt) res.cookies.set(GUTSCHEIN_COOKIE, START_GUTSCHEIN.code, { path: "/", httpOnly: true, sameSite: "lax", maxAge: GUTSCHEIN_TAGE * 86_400, secure: process.env.NODE_ENV === "production" });
  return res;
}
