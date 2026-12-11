import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { createMagicLink } from "@/lib/magic";

/**
 * Einmal-Anmelde-Link ERZEUGEN — nur mit CRON_SECRET (gleicher Schutz
 * wie /api/jobs/run; Vercel-Cron-Header oder x-cron-secret). Kein
 * offener Endpunkt: Ohne Secret keine Links, und Links entstehen nur
 * für BESTEHENDE Konten. Gedacht für den Support-Notfall (Kontoinhaber
 * kommt nicht an sein Postfach), nicht als normaler Login-Weg.
 */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "") || req.headers.get("x-cron-secret") || "";
  if (!secret || given !== secret) {
    return NextResponse.json({ error: "Nicht autorisiert." }, { status: 401 });
  }
  const body = await req.json().catch(() => ({}));
  const email = String(body.email || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "E-Mail fehlt oder ist ungültig." }, { status: 400 });
  }
  const user = await findUser(email).catch(() => null);
  if (!user) {
    return NextResponse.json({ error: "Kein Konto mit dieser E-Mail." }, { status: 404 });
  }
  const { token, expiresAt } = await createMagicLink(email);
  const base = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
  return NextResponse.json({ ok: true, url: `${base}/api/auth/magic?token=${token}`, expiresAt });
}
