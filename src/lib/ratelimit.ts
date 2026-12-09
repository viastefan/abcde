/**
 * Einfaches In-Memory-Rate-Limit für sensible Endpunkte (Login/Registrierung).
 * Best effort: wirkt pro Server-Instanz — besser als nichts, ersetzt aber
 * kein vorgeschaltetes Limit (Vercel Firewall), sobald das Projekt wächst.
 */
type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= max) return false;
  bucket.count += 1;
  return true;
}

/** Client-IP aus den üblichen Proxy-Headern (Vercel setzt x-forwarded-for). */
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") || "";
  return fwd.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unbekannt";
}
