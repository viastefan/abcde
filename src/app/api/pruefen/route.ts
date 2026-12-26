import { NextResponse } from "next/server";
import { findProof, showProofCode } from "@/lib/pdf-proof";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";

/** Öffentlich: Prüfnummer einer PDF nachsehen. Optional der SHA-256 der Datei zum Vergleich. Gibt nie Inhalte aus. */
export async function POST(req: Request) {
  if (!(await rateLimitOk("pruefen-ip:" + clientIp(req), 30, 10 * 60_000))) {
    return NextResponse.json({ error: "Zu viele Versuche. Bitte in ein paar Minuten noch einmal." }, { status: 429 });
  }
  const body = (await req.json().catch(() => null)) as { code?: unknown; sha256?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code : "";
  const sha = typeof body?.sha256 === "string" ? body.sha256.toLowerCase() : "";
  const rec = await findProof(code);
  if (!rec) return NextResponse.json({ found: false });
  return NextResponse.json({
    found: true,
    code: showProofCode(rec.code),
    at: rec.at,
    pages: rec.pages,
    fileChecked: /^[0-9a-f]{64}$/.test(sha),
    fileMatches: /^[0-9a-f]{64}$/.test(sha) ? sha === rec.sha256 : null,
  });
}
