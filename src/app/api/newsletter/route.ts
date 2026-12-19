import { NextResponse } from "next/server";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";
import { cleanEmail, subscribe } from "@/lib/newsletter";

/** Newsletter-Anmeldung (öffentlich). Antwort immer gleich, damit niemand Adressen erraten kann. */
export async function POST(req: Request) {
  if (!(await rateLimitOk(`newsletter:${clientIp(req)}`, 5, 60 * 60 * 1000))) {
    return NextResponse.json({ error: "Zu viele Versuche. Bitte versuche es später noch einmal." }, { status: 429 });
  }
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  if (typeof b.website === "string" && b.website) return NextResponse.json({ ok: true }); // Honigtopf
  const email = cleanEmail(b.email);
  if (!email) return NextResponse.json({ error: "Bitte gib eine gültige E-Mail-Adresse an." }, { status: 400 });
  if (b.consent !== true) return NextResponse.json({ error: "Bitte stimme dem Newsletter zu." }, { status: 400 });
  await subscribe(email, typeof b.source === "string" ? b.source : "website");
  return NextResponse.json({ ok: true });
}
