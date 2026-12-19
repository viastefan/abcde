import { cookies, headers } from "next/headers";

/** Am Handy im Browser zuerst zur App. `null` = einfach weiter. Die Apps selbst und Tablets sind nie gemeint. */
export async function mobileGate(query: Record<string, string | string[] | undefined>): Promise<{ ios: boolean; store: string } | null> {
  if (query.embed === "1") return null;
  const ua = (await headers()).get("user-agent") || "";
  const ios = /iPhone|iPod/.test(ua);
  const android = /Android/.test(ua) && /Mobile/.test(ua);
  if (!(ios || android) || /Schifta-/.test(ua)) return null;
  const jar = await cookies();
  if (jar.get("schifta-browser")) return null;
  // Wer gerade Claude, ChatGPT oder Gemini verbindet, braucht hier die Anmeldung, nicht die App.
  if (/^(\/|%2F)verbinden(\?|%3F)/i.test(jar.get("schifta_next")?.value || "")) return null;
  return { ios, store: (ios ? process.env.NEXT_PUBLIC_APPSTORE_URL || process.env.NEXT_PUBLIC_TESTFLIGHT_URL : process.env.NEXT_PUBLIC_PLAY_URL) || "" };
}
