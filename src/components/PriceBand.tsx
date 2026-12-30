import Spitze from "@/components/site/Spitze";
import Link from "next/link";
import { splitLead } from "@/lib/splitLead";
import PriceCalculator from "./PriceCalculator";
import { TEAM_PREIS_EUR_PRO_PERSON } from "@/lib/tarif";
import { getServerT } from "@/lib/i18n/server";

/**
 * Preise auf der Startseite (Website-Umbau 13.12.2026): alle Zahlen aus
 * lib/tarif.ts (eine Quelle). Rechner statt Text, keine Haupttaste — der
 * Weg zur Preis-Seite ist ein ruhiger Link.
 */
export default async function PriceBand() {
  const { t } = await getServerT();
  return (
    <section id="preise" className="scroll-mt-28 py-20 sm:py-32">
      <h2 className="max-w-3xl">{splitLead(t("site.price.h2", { p: TEAM_PREIS_EUR_PRO_PERSON ?? "" }))}</h2>
      <div className="mt-12">
        <PriceCalculator compact />
      </div>
      <Link prefetch={false} href="/preise" className="site-link mt-8 inline-block text-[18px] font-bold">
        {t("site.price.link")}<Spitze />
      </Link>
    </section>
  );
}
