import SeitenLd from "@/components/site/SeitenLd";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import StundenzettelTool from "@/components/site/StundenzettelTool";
import SiteIcon from "@/components/site/SiteIcon";

export const metadata: Metadata = {
  title: "Stundenzettel Vorlage kostenlos: drucken oder für Excel | Stundello",
  description: "Kostenlose Stundenzettel-Vorlage für Reinigung, Hausmeister und Pflege. Monat wählen, drucken oder als Excel-Datei laden. Ohne Anmeldung.",
  alternates: { canonical: "/stundenzettel" },
};

const SO = [
  { ico: "team", t: "Name und Objekt eintragen", d: "Beides steht danach oben auf dem Blatt." },
  { ico: "uhr", t: "Monat wählen", d: "Die Tage stimmen für jeden Monat, Wochenenden sind grau markiert." },
  { ico: "dokumente", t: "Drucken oder laden", d: "Ausdrucken, als PDF speichern oder die gleiche Tabelle für Excel laden." },
] as const;

/**
 * Stundenzettel-Vorlage (Stefan, 23.12.2026): Kopf im Aufbau der Wissens-Beiträge (`bga`), darunter die Vorlage als
 * Blatt auf ruhiger Bühne, drei Schritte und der Hinweis zur Aufzeichnungspflicht. Stil: `szt` und `szs` am Ende
 * von site-head.css.
 */
export default function StundenzettelPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <SeitenLd pfad="/stundenzettel" name="Stundenzettel" />
        <article className="bga szs">
          <header className="bga-kopf">
            <p className="bga-meta"><span className="bga-tag">Vorlage</span><span>Kostenlos</span><span>Ohne Anmeldung</span><span>Für jeden Monat</span></p>
            <h1>Stundenzettel Vorlage.</h1>
            <p className="bga-lead">Name und Objekt eintragen, Monat wählen, ausdrucken oder als PDF speichern. Für Excel gibt es die gleiche Tabelle als Datei. Wochenenden sind grau markiert, unten stehen zwei Felder für die Unterschrift.</p>
          </header>
          <StundenzettelTool />
          <ol className="szs-so">
            {SO.map((x, i) => (
              <li key={x.t}>
                <SiteIcon name={x.ico} size={44} />
                <span><small>Schritt {i + 1}</small><b>{x.t}</b><span>{x.d}</span></span>
              </li>
            ))}
          </ol>
          <p className="fg-note szs-note">Arbeitgeber müssen Beginn, Ende und Dauer der Arbeitszeit aufzeichnen.</p>
          <section className="bga-los">
            <div>
              <h2>Stundenzettel ohne Papier</h2>
              <p>Mit Stundello startet und beendet jeder Mitarbeiter die Schicht per Handy, und die Zeiten landen von selbst in der Abrechnung.</p>
            </div>
            <div className="bga-los-acts">
              <Link prefetch={false} href="/register" className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">Kostenlos ausprobieren</Link>
              <Link prefetch={false} href="/funktionen" className="bga-zweit">Funktionen ansehen</Link>
            </div>
          </section>
        </article>
        <SiteFooter />
      </main>
    </div>
  );
}
