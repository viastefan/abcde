import Link from "next/link";
import { BRAND } from "@/lib/brand";
import SiteHero from "@/components/SiteHero";
import SiteIris from "@/components/SiteIris";
import SiteNav from "@/components/SiteNav";
import DemoPlay from "@/components/DemoPlay";
import ConnectorsBand from "@/components/ConnectorsBand";
import FinaleBand from "@/components/FinaleBand";
import Reveal from "@/components/Reveal";
import PriceBand from "@/components/PriceBand";
import SiteChat from "@/components/SiteChat";
import { SiteFooter, siteScopeClass } from "@/components/SiteChrome";

/**
 * Drei ruhige Karten statt fünf Wechsel-Blöcken (13.12.2026, „clean wie
 * bei Claude"): je Karte ein Titel, ein Satz, der echte Screen. Der Rest
 * steht auf /funktionen.
 */
const cards = [
  {
    img: "/screens/kalender.png",
    alt: "Schifta Monats-Kalender mit Team-Planung",
    title: "Planen",
    text: "Putzpläne je Objekt. Jede Änderung sofort auf jedem Handy.",
  },
  {
    img: "/screens/pause.png",
    alt: "Schifta Arbeitsuhr mit laufender Pause",
    title: "Erfassen",
    text: "Ein Tipp, die Zeit läuft. Der Stundenzettel schreibt sich selbst.",
  },
  {
    img: "/screens/admin-heute.png",
    alt: "Schifta Betreiber-Heute-Ansicht",
    title: "Nachweisen",
    text: "Rundgang mit Fotos, Kontrolle, Rechnung aus den Zeiten.",
  },
];

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

/**
 * Sichtbarkeits-Prinzip (Bündel 4): Organization + WebSite +
 * SoftwareApplication als ein verknüpfter Graph. Nur Fakten, die die
 * Seite selbst hergibt — keine Preise (Team-Preise sind laut FAQ noch
 * nicht festgelegt), keine Bewertungen, keine Kundenzahlen.
 */
const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: BRAND.name,
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/icons/icon-512.png`,
      description: BRAND.description,
      founder: { "@type": "Person", name: "Stefan Dirnberger" },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: BRAND.name,
      url: `${SITE_URL}/`,
      inLanguage: "de",
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE_URL}/#app`,
      name: BRAND.name,
      url: `${SITE_URL}/`,
      description: BRAND.description,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      inLanguage: "de",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      publisher: { "@id": `${SITE_URL}/#organization` },
    },
  ],
};

export default function Home() {
  return (
    <div className={siteScopeClass}>
    <main className="w-full">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Neu aufgebaut am 13.12.2026 („komplett clean wie bei Claude"):
          Kopf ohne Info-Leiste, mittiger Hero mit Schifta Iris und
          Mini-Video, drei Karten, spielbare Demo, Konnektoren, Preise,
          Abschluss. Personen-Kugel und Hero-Ebenen sind raus. */}
      <SiteNav />
      <SiteHero />

      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <section id="funktionen" className="scroll-mt-28 pt-24 sm:pt-32">
          <div className="flex flex-col items-center text-center">
            <SiteIris size={40} seed={4} />
            <h2 className="mt-5 max-w-2xl text-[34px] font-bold leading-[1.05] tracking-[-0.03em] sm:text-[48px]">
              Alles, was dein Team draußen braucht.
            </h2>
          </div>
          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {cards.map((c) => (
              <Reveal key={c.title}>
                <article className="flex h-full flex-col overflow-hidden rounded-[26px] bg-white">
                  <div className="px-7 pt-7">
                    <h3 className="text-[22px] font-bold tracking-tight">{c.title}</h3>
                    <p className="mt-2 text-[15.5px] font-medium leading-[1.5] text-soft">{c.text}</p>
                  </div>
                  <div className="mt-6 flex flex-1 items-end justify-center px-8">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={c.img}
                      alt={c.alt}
                      loading="lazy"
                      className="h-[300px] w-auto max-w-full rounded-t-[22px] object-cover object-top shadow-[0_20px_50px_-30px_rgba(19,23,34,0.5)]"
                    />
                  </div>
                </article>
              </Reveal>
            ))}
          </div>
          <div className="mt-8 text-center">
            <Link href="/funktionen" className="text-[15px] font-semibold text-primary transition hover:opacity-70">
              Alle Funktionen ansehen →
            </Link>
          </div>
        </section>

        <DemoPlay />
      </div>

      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      {/* KI-Konnektoren — eigene KI verbinden (Bündel 13, 11.12.2026) */}
      <ConnectorsBand />

      {/* Preis & Vergleich — nur belegte Fakten (11.12.2026) */}
      <PriceBand />

      {/* Abschluss: animierte IRIS-Bühne statt statischer CTA-Fläche
          (Stefan, 11.12.2026, 16:05 Uhr) */}
      <div className="py-16 sm:py-24">
        <FinaleBand />
      </div>

      {/* Fuß */}
      <SiteFooter />
      </div>
    </main>
    <SiteChat />
    </div>
  );
}
