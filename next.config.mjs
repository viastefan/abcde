/** @type {import('next').NextConfig} */
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "geolocation=(self), camera=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  {
    key: "Content-Security-Policy",
    value:
      "default-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' https://maps.googleapis.com https://maps.gstatic.com; connect-src 'self' https:; font-src 'self' data:; frame-src 'self' https://www.openstreetmap.org https://www.google.com https://maps.google.com; base-uri 'self'; form-action 'self'",
  },
  // Framing steuert die Middleware (src/middleware.ts): Standard DENY —
  // NUR die Demo (Einstieg /demo-start + App mit Demo-Sitzung) darf von
  // der eigenen Website eingebettet werden (interaktive Website,
  // Stefan 11.12.2026). frame-ancestors steht deshalb NICHT mehr hier,
  // sondern kommt als eigene, schnittmengen-bildende CSP aus der
  // Middleware; X-Frame-Options ebenso.
];

const nextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
