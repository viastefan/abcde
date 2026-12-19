import { NextResponse } from "next/server";
import { newsletterBestaetigen } from "@/lib/newsletter";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const ziel = (stand: string) => NextResponse.redirect(new URL(`/newsletter?stand=${stand}`, url.origin), 303);
  if (!(await rateLimitOk(`newsletter-link:${clientIp(req)}`, 30, 10 * 60 * 1000))) return ziel("spaeter");
  const abo = await newsletterBestaetigen(url.searchParams.get("id"), url.searchParams.get("t"));
  return ziel(abo ? "ok" : "ungueltig");
}
