import { NextResponse, type NextRequest } from "next/server";
import { MARKT_WEBSITE } from "@/lib/market-switch";
import { createTokenEdge, parseTokenEdge, SESSION_TTL_SECONDS } from "@/lib/token-edge";

/**
 * Session-Härtung: Ablauf + Rotation.
 * Das Session-Cookie trägt einen Ablauf (30 Tage, im Token). Zusätzlich
 * rotiert die Middleware das Token, sobald es älter als 24 Stunden ist
 * (oder noch kein Ausstellungsdatum hat): frisches Token, gleicher Nutzer,
 * neue Laufzeit — ein abgegriffenes Token bleibt so nur kurz nutzbar.
 * Ungültige/abgelaufene Tokens lässt die Middleware unverändert durch;
 * die Routen/Seiten erzwingen die Anmeldung wie bisher.
 *
 * Framing-Schutz (interaktive Website, 11.12.2026): Standard ist DENY —
 * keine Seite darf eingebettet werden. Einzige Ausnahme: die DEMO.
 * Der Einstieg /demo-start (legt nur eine Demo-Sitzung an) und die App
 * mit gültiger Demo-Sitzung (das signierte Token trägt user.demo) dürfen
 * von der eigenen Website (frame-ancestors 'self') in den Geräte-Rahmen
 * der Startseite eingebettet werden. Die authentifizierte App mit echten
 * Konten bleibt strikt DENY — geprüft wird das signierte Token am Edge,
 * kein URL-Parameter.
 */
/** Dieselbe Richtlinie wie in next.config.mjs (dort für Pfade ohne Middleware). Ändert sich eine, ändert sich die andere. */
const DEV = process.env.NODE_ENV === "development";
const BASE_CSP = `default-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'${DEV ? " 'unsafe-eval'" : ""} https://maps.googleapis.com https://maps.gstatic.com; connect-src 'self' https:${DEV ? " ws:" : ""}; font-src 'self' data:; frame-src 'self' https://www.openstreetmap.org https://www.google.com https://maps.google.com; base-uri 'self'; form-action 'self'`;

const ROTATE_AFTER_SECONDS = 24 * 60 * 60;
const COOKIE = "tmax_session";

export async function middleware(req: NextRequest) {
  const res = NextResponse.next();
  const path = req.nextUrl.pathname;
  // Marktplatz ist von der Website genommen (lib/market-switch.ts): echte Umleitung, bevor die Ladehülle erscheint.
  if (path === "/marktplatz" && !MARKT_WEBSITE) return NextResponse.redirect(new URL("/funktionen", req.url));

  const token = req.cookies.get(COOKIE)?.value;
  const data = token ? await parseTokenEdge(token) : null;

  // ── Framing: nur die Demo darf (same-origin) eingebettet werden ──
  const isDemoEntry = path === "/demo-start";
  const isApp = path === "/app" || path.startsWith("/app/");
  const frameable = isDemoEntry || (isApp && Boolean(data?.user?.demo));
  res.headers.set("X-Frame-Options", frameable ? "SAMEORIGIN" : "DENY");
  // Sicherheits-Fix (22.12.2026): Bisher stand hier NUR frame-ancestors und überschrieb damit die ganze
  // Richtlinie aus next.config.mjs. Live kam deshalb kein script-src, kein default-src an.
  // Jetzt: die volle Richtlinie plus die Einbettungs-Regel.
  res.headers.set("Content-Security-Policy", `${BASE_CSP}; frame-ancestors ${frameable ? "'self'" : "'none'"}`);

  // Nach dem Login zurück zu „KI verbinden" (Ziel merkt sich app/verbinden). Nur dieses eine Ziel.
  const back = req.cookies.get("schifta_next")?.value;
  if (isApp && back && data && !data.user?.demo) {
    // Next hat das Cookie schon entschlüsselt; ein zweites Mal würde Zeichen im Rückweg zerstören.
    const go = back.startsWith("/verbinden?") ? NextResponse.redirect(new URL(back, req.url)) : res;
    go.cookies.set("schifta_next", "", { path: "/", maxAge: 0 });
    if (go !== res) return go;
  }

  if (path.startsWith("/api/auth")) return res;
  if (!token || !data) return res;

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
  matcher: [
    "/app/:path*",
    "/betreiber",
    "/api/:path*",
    "/demo-start",
    "/verbinden",
    "/",
    "/funktionen",
    "/marktplatz",
    "/reinigung",
    "/vergleich",
    "/preise",
    "/ki",
    "/sicherheit",
    "/faq",
    "/kontakt",
    "/impressum",
    "/download",
    "/konto-loeschen",
    "/datenschutz",
    "/login",
    "/register",
    "/einladung/:path*",
    "/passwort-setzen/:path*",
  ],
};
