import type { Metadata } from "next";
import Betreiber from "@/components/betreiber/Betreiber";
import { Anmelden } from "@/components/Anfragen";
import { betreiberStand } from "@/lib/betreiber";

export const metadata: Metadata = { title: "Betreiber", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/** Nur für den Betreiber (lib/betreiber.ts). Alle anderen sehen dieselbe Anmeldung und erfahren nicht, warum es nicht weitergeht. */
export default async function BetreiberPage() {
  const s = await betreiberStand();
  if (s.stand === "fremd") return <Anmelden titel="Anmelden" satz="Wir schicken dir einen Code per E-Mail." />;
  return <Betreiber stand={s.stand} me={s.stand === "zu" ? "" : s.me.email} />;
}
