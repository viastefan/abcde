import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import { ANTWORTEN, KURZ, LANG, NICHT, STAND, STAND_WORT, STECKBRIEF } from "@/lib/fakten";
import { Fragen, Karten, Kopf, Mehr, Seite, Teil, seite as s } from "@/components/neu/Seite";
import h from "@/components/neu/heimat.module.css";
import { faqLd } from "@/components/site/SeitenTeile";

/**
 * Stundello in Kürze (Stefan, 02.01.2027: „baue Website für GEO aus"): Steckbrief und kurze Antworten zum Nachlesen und Zitieren, für Menschen und für KI-Suchen.
 * Alle Angaben kommen aus lib/fakten.ts (Preise aus lib/tarif.ts). Hier nichts ergänzen, was dort nicht steht.
 */
const TITEL = `${BRAND.name} in Kürze: Steckbrief, Preise, Antworten`;
const BESCHR = `${KURZ} Steckbrief, Preise und kurze Antworten auf einen Blick. Stand ${STAND_WORT}.`;

export const metadata: Metadata = {
  title: TITEL,
  description: BESCHR,
  alternates: { canonical: "/fakten" },
  openGraph: { type: "website", url: "/fakten", locale: "de_DE", siteName: BRAND.name, title: TITEL, description: BESCHR, images: [{ url: "/og-stundello.png?v=6", width: 1200, height: 630, alt: BRAND.name }] },
};

const jsonLd = [
  { "@context": "https://schema.org", "@type": "WebPage", "@id": `${SITE_URL}/fakten`, name: TITEL, description: BESCHR, url: `${SITE_URL}/fakten`, inLanguage: "de", dateModified: STAND, isPartOf: { "@id": `${SITE_URL}/#website` }, about: { "@id": `${SITE_URL}/#app` }, mainEntity: { "@id": `${SITE_URL}/#app` } },
  faqLd(ANTWORTEN),
];

export default function FaktenPage() {
  return (
    <Seite ld={jsonLd} krume={["/fakten", "Stundello in Kürze"]}>
      <Kopf h1="Stundello" grau="in Kürze." satz={`${KURZ} ${LANG}`} tasten={[["/register?von=fakten", "Kostenlos starten"], ["/faq", "Alle Fragen"]]} />
      <Teil h="Der Steckbrief." grau>
        <dl className={h.fakten} data-lang lang="de">{STECKBRIEF.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>
        <p className={s.fussnote}>Stand: {STAND_WORT}. Alle Preise netto.</p>
      </Teil>
      <Fragen h="Kurze Antworten." fragen={ANTWORTEN} />
      <Teil h="Was Stundello" hell="nicht ist." grau>
        <Karten spalten={4} karten={NICHT.map(([h3, p, z]) => ({ h: h3, p, z }))} />
        <Mehr links={[["/preise", "Preise im Rechner"], ["/daten", "Wo deine Daten liegen"], ["/unternehmen", "Wer Stundello baut"]]} />
      </Teil>
    </Seite>
  );
}
