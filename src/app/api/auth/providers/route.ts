import { NextResponse } from "next/server";
import { appleAppConfig, oauthEnabled } from "@/lib/oauth";

/** Welche Anbieter wirklich eingerichtet sind. Die App zeigt nur diese Tasten. */
export const dynamic = "force-dynamic";
export const GET = () => NextResponse.json({ google: oauthEnabled("google"), apple: oauthEnabled("apple"), appleApp: appleAppConfig() !== null });
