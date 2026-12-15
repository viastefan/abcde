import { NextResponse } from "next/server";
import { oauthEnabled } from "@/lib/oauth";

/** Welche Anbieter wirklich eingerichtet sind. Die App zeigt nur diese Tasten. */
export const dynamic = "force-dynamic";
export const GET = () => NextResponse.json({ google: oauthEnabled("google") });
