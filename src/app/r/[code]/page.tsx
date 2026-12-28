import type { Metadata } from "next";
import { headers } from "next/headers";
import { getServerT } from "@/lib/i18n/server";
import { APP_DE } from "@/lib/i18n/app-de";
import { rateLimitOk } from "@/lib/ratelimit";
import { openSign, publicSign } from "@/lib/signs";
import { teamView } from "@/lib/signs-team";
import RaumSchild, { SchildWeg } from "./RaumSchild";

export const metadata: Metadata = { title: "Raum-Schild", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";
const KEYS = Object.keys(APP_DE).filter((k) => k.startsWith("rs."));

/** Hier landet, wer das Schild an einer Tür scannt (Regeln: lib/signs.ts). Fertig vom Server, damit nichts lädt. */
export default async function SchildPage({ params }: { params: Promise<{ code: string }> }) {
  const { t, locale } = await getServerT();
  const texts = Object.fromEntries(KEYS.map((k) => [k, t(k)]));
  const h = await headers(), ip = (h.get("x-forwarded-for") || "").split(",")[0].trim() || "unbekannt";
  const code = (await params).code;
  const hit = (await rateLimitOk(`schild:ip:${ip}`, 240, 3600_000)) ? await openSign(code) : null;
  if (!hit) return <SchildWeg title={texts["rs.gone"]} text={texts["rs.goneSub"]} />;
  return <RaumSchild code={hit.sign.code} first={{ ...publicSign(hit), mine: null, team: await teamView(hit) }} texts={texts} locale={locale} />;
}
