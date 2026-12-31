// Nur auf localhost: "next dev" braucht eval und eine offene Leitung fürs Neuladen.
const DEV = process.env.NODE_ENV === "development";

/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "geolocation=(self), camera=(self), microphone=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  {
    key: "Content-Security-Policy",
    value:
      `default-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'${DEV ? " 'unsafe-eval'" : ""} https://maps.googleapis.com https://maps.gstatic.com; connect-src 'self' https:${DEV ? " ws:" : ""}; font-src 'self' data:; frame-src 'self' https://www.openstreetmap.org https://www.google.com https://maps.google.com; base-uri 'self'; form-action 'self'`,
  },
  // Framing steuert die Middleware (src/middleware.ts): Standard DENY —
  // NUR die Demo (Einstieg /demo-start + App mit Demo-Sitzung) darf von
  // der eigenen Website eingebettet werden (interaktive Website,
  // Stefan 11.12.2026). frame-ancestors steht deshalb NICHT mehr hier,
  // sondern kommt als eigene, schnittmengen-bildende CSP aus der
  // Middleware; X-Frame-Options ebenso.
];

// Stand dieses Builds: Commit auf Vercel, sonst der Bau-Zeitpunkt.
// Die App vergleicht ihn mit /api/version und lädt sich selbst neu,
// sobald ein neuerer Stand live ist (installierte App auf dem iPhone
// blieb sonst tagelang im Speicher auf dem alten Stand).
// Einmal festlegen und in die Umgebung schreiben: Next liest die
// Konfiguration in mehreren Prozessen — so tragen Server und App
// denselben Stand.
process.env.SCHIFTA_BUILD_ID ||= (process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now())).slice(0, 12);
const BUILD_ID = process.env.SCHIFTA_BUILD_ID;

const nextConfig = {
  // Datenbank nur auf dem Server: store.ts wird über Typen und Hilfen auch von Ansichten eingebunden.
  serverExternalPackages: ["postgres"],
  webpack: (config, { isServer }) => {
    if (!isServer) config.resolve.alias = { ...config.resolve.alias, postgres: false };
    return config;
  },
  devIndicators: false,
  // Unterseiten sofort: bereits geladene Seiten bleiben im Browser, nichts wird beim Wechseln neu geholt.
  experimental: { staleTimes: { dynamic: 300, static: 600 } },
  env: { NEXT_PUBLIC_BUILD_ID: BUILD_ID },
  // /probieren ist entfernt (Stefan, 18.12.2026): alte Links landen direkt in der Demo.
  async redirects() {
    return [
      { source: "/probieren", has: [{ type: "query", key: "als", value: "frei" }], destination: "/demo-start?as=free", permanent: false },
      { source: "/probieren", destination: "/demo-start", permanent: false },
    ];
  },
  async headers() {
    // Bilder und Töne der Website: ohne Fassung einen Tag, mit ?v=… für immer. Vorher fragte der Browser jedes Bild bei jedem Besuch neu an.
    const ruhig = (v) => [{ key: "Cache-Control", value: v }], ordner = "/:ordner(media|photos|images|kugel|geraete|screens|preis|brand|fonts)/:datei*";
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: ordner, headers: ruhig("public, max-age=86400, stale-while-revalidate=604800") },
      { source: ordner, has: [{ type: "query", key: "v" }], headers: ruhig("public, max-age=31536000, immutable") },
    ];
  },
};

export default nextConfig;
