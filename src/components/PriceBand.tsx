import Link from "next/link";
import PriceCalculator from "./PriceCalculator";
import { TEAM_PREIS_EUR_PRO_PERSON } from "@/lib/tarif";

/**
 * Preise auf der Startseite (Website-Umbau 13.12.2026): alle Zahlen aus
 * lib/tarif.ts (eine Quelle). Rechner statt Text, keine Haupttaste — der
 * Weg zur Preis-Seite ist ein ruhiger Link.
 */
export default function PriceBand() {
  return (
    <section id="preise" className="scroll-mt-28 py-20 sm:py-32">
      <h2 className="max-w-3xl">{TEAM_PREIS_EUR_PRO_PERSON} € je Mitarbeiter. Die KI inklusive.</h2>
      <p className="mt-5 max-w-2xl text-soft">
        Der Preis steht offen da, nicht erst nach einem Verkaufsgespräch. Wer nur koordiniert, zählt nicht mit.
      </p>
      <div className="mt-12">
        <PriceCalculator compact />
      </div>
      <Link href="/preise" className="site-link mt-8 inline-block text-[18px] font-bold">
        Alle Preise und der Vergleich →
      </Link>
    </section>
  );
}
