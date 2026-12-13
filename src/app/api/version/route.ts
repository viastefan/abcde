import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Welcher Stand ist gerade live? Ohne Anmeldung, ohne Daten. */
export function GET() {
  return NextResponse.json(
    { id: process.env.NEXT_PUBLIC_BUILD_ID || "" },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
