import { NextResponse, type NextRequest } from "next/server";
import { createTokenEdge, parseTokenEdge, SESSION_TTL_SECONDS } from "@/lib/token-edge";

/**
 * Session-Härtung: Ablauf + Rotation.
 * Das Session-Cookie trägt einen Ablauf (30 Tage, im Token). Zusätzlich
 * rotiert die Middleware das Token, sobald es älter als 24 Stunden ist
 * (oder noch kein Ausstellungsdatum hat): frisches Token, gleicher Nutzer,
 * neue Laufzeit — ein abgegriffenes Token bleibt so nur kurz nutzbar.
 * Ungültige/abgelaufene Tokens lässt die Middleware unverändert durch;
 * die Routen/Seiten erzwingen die Anmeldung wie bisher.
 */
const ROTATE_AFTER_SECONDS = 24 * 60 * 60;
const COOKIE = "tmax_session";

export async function middleware(req: NextRequest) {
  const res = NextResponse.next();
  if (req.nextUrl.pathname.startsWith("/api/auth")) return res;

  const token = req.cookies.get(COOKIE)?.value;
  if (!token) return res;
  const data = await parseTokenEdge(token);
  if (!data) return res;

  const now = Math.floor(Date.now() / 1000);
  const age = data.iat === null ? Infinity : now - data.iat;
  if (age > ROTATE_AFTER_SECONDS) {
    const fresh = await createTokenEdge(data.user);
    res.cookies.set(COOKIE, fresh, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: SESSION_TTL_SECONDS,
      secure: process.env.NODE_ENV === "production",
    });
  }
  return res;
}

export const config = {
  matcher: ["/app/:path*", "/api/:path*"],
};
