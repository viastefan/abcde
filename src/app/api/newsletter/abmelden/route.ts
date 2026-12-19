import { NextResponse } from "next/server";
import { unsubscribe } from "@/lib/newsletter";
import { appBaseUrl } from "@/lib/appurl";

/** Link aus der Mail: ein Klick, danach zurück auf die Newsletter-Seite. */
export async function GET(req: Request) {
  const ok = await unsubscribe(new URL(req.url).searchParams.get("t") || "").catch(() => false);
  return NextResponse.redirect(`${appBaseUrl()}/newsletter?status=${ok ? "abgemeldet" : "ungueltig"}`, 303);
}
