import { NextResponse } from "next/server";
import { confirm } from "@/lib/newsletter";
import { appBaseUrl } from "@/lib/appurl";

/** Link aus der Mail: ein Klick, danach zurück auf die Newsletter-Seite. */
export async function GET(req: Request) {
  const ok = await confirm(new URL(req.url).searchParams.get("t") || "").catch(() => false);
  return NextResponse.redirect(`${appBaseUrl()}/newsletter?status=${ok ? "bestaetigt" : "ungueltig"}`, 303);
}
