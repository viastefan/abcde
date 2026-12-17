import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/**
 * Bild von einer fremden Adresse holen (Objektbild per Link,
 * Stefan, 14.12.2026). Schutz gegen SSRF: nur https, keine privaten
 * oder lokalen Ziele, höchstens 3 Weiterleitungen, nur Rasterbilder,
 * höchstens 2,2 MB. Ergebnis ist eine Data-URL für storePhoto.
 */
const MAX = 2_200_000;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function privateV4(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224
  );
}
function privateIp(ip: string): boolean {
  if (isIP(ip) === 4) return privateV4(ip);
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return privateV4(v.slice(7));
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb");
}

async function safeUrl(raw: string): Promise<URL | null> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password) return null;
  if (u.port && u.port !== "443") return null;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return null;
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length || addrs.some((a) => privateIp(a.address))) return null;
  return u;
}

export type RemoteImageError = "url" | "fetch" | "type" | "size";

export async function fetchImageAsDataUrl(raw: string): Promise<{ dataUrl: string } | { error: RemoteImageError }> {
  let next = raw.trim();
  for (let hop = 0; hop < 4; hop++) {
    const u = await safeUrl(next);
    if (!u) return { error: "url" };
    const res = await fetch(u, {
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: { Accept: "image/webp,image/png,image/jpeg;q=0.9", "User-Agent": "Stundello/1.0 (+https://www.stundello.de)" },
    }).catch(() => null);
    if (!res) return { error: "fetch" };
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) return { error: "fetch" };
      next = new URL(loc, u).toString();
      continue;
    }
    if (!res.ok || !res.body) return { error: "fetch" };
    const type = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    if (!TYPES.has(type)) return { error: "type" };
    const len = Number(res.headers.get("content-length") || 0);
    if (len > MAX) return { error: "size" };
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > MAX) {
        await reader.cancel().catch(() => {});
        return { error: "size" };
      }
      chunks.push(value);
    }
    if (!total) return { error: "fetch" };
    return { dataUrl: `data:${type};base64,${Buffer.concat(chunks).toString("base64")}` };
  }
  return { error: "fetch" };
}

/** Straßenansicht zur Adresse (Google Street View Static API), nur
 *  wenn ein Key da ist und Google an der Adresse ein Bild hat. */
export async function streetViewDataUrl(address: string): Promise<string | null> {
  const key = process.env.GOOGLE_MAPS_API_KEY || process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!key || !address.trim()) return null;
  const loc = encodeURIComponent(address.trim());
  const meta = await fetch(`https://maps.googleapis.com/maps/api/streetview/metadata?location=${loc}&source=outdoor&key=${key}`, {
    signal: AbortSignal.timeout(6000),
  })
    .then((r) => (r.ok ? (r.json() as Promise<{ status?: string }>) : null))
    .catch(() => null);
  if (meta?.status !== "OK") return null;
  const res = await fetch(
    `https://maps.googleapis.com/maps/api/streetview?size=1200x720&scale=1&fov=75&pitch=8&source=outdoor&location=${loc}&key=${key}`,
    { signal: AbortSignal.timeout(8000) },
  ).catch(() => null);
  if (!res?.ok) return null;
  const type = (res.headers.get("content-type") || "image/jpeg").split(";")[0];
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length || buf.length > MAX) return null;
  return `data:${type};base64,${buf.toString("base64")}`;
}
