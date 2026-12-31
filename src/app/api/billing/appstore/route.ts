import { NextResponse } from "next/server";
import { appleMeldung } from "@/lib/appstore";

/** Apple meldet hier Verlängerung, Kündigung und Erstattung (App Store Server Notifications V2). Die Unterschrift ist der Ausweis. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const r = await appleMeldung(body.signedPayload);
  if (r === "ungültig") return NextResponse.json({ error: "Nicht von Apple unterschrieben." }, { status: 400 });
  return NextResponse.json({ ok: true });
}
