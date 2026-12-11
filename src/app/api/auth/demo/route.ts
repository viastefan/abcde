import { NextResponse } from "next/server";
import { createSessionToken, sessionCookieHeader } from "@/lib/auth";
import { ensureDemoData } from "@/lib/demo";

/**
 * Demo-Zugang vom ersten Screen („Demo ansehen"): Legt die Beispiel-Daten
 * bei Bedarf an und meldet direkt an — als Admin (Standard) oder als
 * Mitarbeiter ({ as: "worker" }). Die Sitzung trägt `demo: true`; die
 * Demo-Firma ist als solche markiert, echte Aktionen nach außen
 * (Mailversand) unterbleiben.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const { admin, worker } = await ensureDemoData();
  const user = body?.as === "worker" ? worker : admin;
  const token = createSessionToken({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    epoch: user.sessionEpoch || 0,
    demo: true,
  });
  return NextResponse.json(
    { ok: true, demo: true, role: user.role },
    { headers: { "Set-Cookie": sessionCookieHeader(token) } },
  );
}
