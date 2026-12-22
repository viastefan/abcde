import SeitenLd from "@/components/site/SeitenLd";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import StundenzettelTool from "@/components/site/StundenzettelTool";

export const metadata: Metadata = {
  title: "Stundenzettel Vorlage kostenlos: drucken oder für Excel | Stundello",
  description: "Kostenlose Stundenzettel-Vorlage für Reinigung, Hausmeister und Pflege. Monat wählen, drucken oder als Excel-Datei laden. Ohne Anmeldung.",
  alternates: { canonical: "/stundenzettel" },
};

export default function StundenzettelPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <SeitenLd pfad="/stundenzettel" name="Stundenzettel" />
        <div className="bl">
          <h1>Stundenzettel Vorlage. <span>Kostenlos, ohne Anmeldung, für jeden Monat.</span></h1>
          <p>Name und Objekt eintragen, Monat wählen, ausdrucken oder als PDF speichern. Für Excel gibt es die gleiche Tabelle als Datei. Wochenenden sind grau markiert, unten stehen zwei Felder für die Unterschrift.</p>
          <StundenzettelTool />
          <p className="bl-note">
            Arbeitgeber müssen Beginn, Ende und Dauer der Arbeitszeit aufzeichnen. Mit <Link href="/funktionen">Stundello</Link> startet und beendet jeder Mitarbeiter die Schicht per Handy, und die Zeiten landen von selbst in der Abrechnung. <Link href="/register">Kostenlos ausprobieren</Link>.
          </p>
        </div>
        <SiteFooter />
      </main>
    </div>
  );
}
