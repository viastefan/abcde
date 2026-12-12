import Link from "next/link";

/**
 * Preis-/Vergleichs-Band (Startseite, 11.12.2026).
 *
 * Vergleichende Werbung, rechtlich sauber (§ 6 UWG: sachlich,
 * prüfbar, nicht irreführend) — NUR belegte Fakten:
 *  - PlanD: veröffentlicht keine Preise; individuelles Angebot erst
 *    nach einer Demo (pland.app; vgl. Bündel 13, Preis-Korrektur §8).
 *  - Mendato: veröffentlichte Pakete ab 99 €/Monat (mendato.com).
 *  - Schifta: Start kostenlos; Team-Preise sind noch NICHT festgelegt
 *    (Stand der FAQ auf dieser Seite) — sobald Stefan sie entschieden
 *    hat, steht hier der echte Preis. KEINE erfundenen Zahlen,
 *    keine Superlative.
 */
export default function PriceBand() {
  return (
    <section id="preise" className="scroll-mt-28 py-16 sm:py-24">
      <h2 className="max-w-3xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
        So günstig, so direkt.
      </h2>
      <p className="mt-4 max-w-xl text-[16px] leading-[1.55] text-soft">
        Bei uns steht der Preis offen da — nicht erst nach einem Verkaufsgespräch.
        Und gestartet wird kostenlos, sofort.
      </p>

      <div className="mt-12 grid gap-4 md:grid-cols-3">
        <article className="rounded-card bg-primary-faint p-7 ring-1 ring-primary/40">
          <h3 className="text-[15px] font-bold tracking-tight text-primary">Schifta</h3>
          <p className="mt-4 text-3xl font-bold leading-[1.08] tracking-tight">
            Kostenlos starten
          </p>
          <p className="mt-3 text-[15px] leading-[1.55] text-soft">
            Sofort loslegen — ohne Demo-Gespräch, ohne Kreditkarte. Der Team-Preis wird
            offen gezeigt, sobald er steht.
          </p>
        </article>
        <article className="rounded-card p-7 ring-1 ring-line">
          <h3 className="text-[15px] font-bold tracking-tight text-soft">PlanD</h3>
          <p className="mt-4 text-3xl font-bold leading-[1.08] tracking-tight">
            Preis nur auf Anfrage
          </p>
          <p className="mt-3 text-[15px] leading-[1.55] text-soft">
            Kein Preis auf der Website — ein individuelles Angebot gibt es erst nach
            einer Demo.
          </p>
        </article>
        <article className="rounded-card p-7 ring-1 ring-line">
          <h3 className="text-[15px] font-bold tracking-tight text-soft">Mendato</h3>
          <p className="mt-4 text-3xl font-bold leading-[1.08] tracking-tight">
            Pakete ab 99 € im Monat
          </p>
          <p className="mt-3 text-[15px] leading-[1.55] text-soft">
            Veröffentlichte Paketpreise — der Einstieg beginnt bei 99 € monatlich.
          </p>
        </article>
      </div>

      <p className="mt-6 text-[13px] font-medium text-faint">
        Sachlicher Vergleich, Stand Dezember 2026 — alle Angaben auf den Websites der
        Anbieter prüfbar (pland.app, mendato.com).
      </p>

      {/* Updates-Thema (Stefan, 23:47 Uhr): gross und ruhig direkt
          bei den Tarifen — in jedem Tarif enthalten. Seit 12.12.2026
          (17:10 Uhr) ohne eigene Fläche: Abschnitte folgen dem
          Theme-Grund, keine abgesetzten Bänder mehr. */}
      <div className="mt-12">
        <p className="text-2xl font-bold leading-[1.12] tracking-[-0.02em] sm:text-3xl">
          Wird jeden Monat besser.
        </p>
        <p className="mt-3 max-w-lg text-[15px] leading-[1.55] text-soft">
          Laufende Updates und die Fortentwicklung sind in jedem Tarif enthalten — ohne Aufpreis.
        </p>
      </div>

      <Link
        href="/vergleich"
        className="mt-6 inline-block text-[15px] font-semibold text-primary transition hover:text-primary/75"
      >
        Zum ausführlichen Vergleich →
      </Link>
    </section>
  );
}
