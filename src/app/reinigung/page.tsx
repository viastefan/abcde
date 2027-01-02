import Iphone from "@/components/site/Iphone";
import Mosaik, { type Stein } from "@/components/neu/Motive";
import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import { Kopf, Seite, Teil, seite as s } from "@/components/neu/Seite";
import Wisch, { type Gutschein } from "@/components/neu/Wisch";
import { signQr } from "@/lib/signs-qr";
import { START_GUTSCHEIN } from "@/lib/tarif";

export const metadata: Metadata = {
  title: `Für Reinigungsbetriebe — ${BRAND.name}`,
  description:
    "Stundello für Reinigungsbetriebe: Putzpläne je Objekt, Rundgänge mit Fotos, Kontrollen durch Auftraggeber, Stundenzettel ohne Zettelwirtschaft. Kostenlos starten.",
  alternates: { canonical: "/reinigung" },
  openGraph: {
    type: "website",
    url: "/reinigung",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Für Reinigungsbetriebe — ${BRAND.name}`,
    description:
      "Putzpläne, Rundgänge, Zeiten — eine App für deinen ganzen Reinigungsbetrieb.",
    images: [{ url: "/og-stundello.png?v=6", width: 1200, height: 630, alt: BRAND.name }],
  },
};

/** Hinter der Scheibe: der Start-Gutschein. Der QR-Code führt auf /gutschein/…, dort wird er gemerkt und beim Buchen abgezogen (lib/gutschein.ts, lib/billing.ts). */
const GUTSCHEIN: Gutschein = {
  gross: `−${START_GUTSCHEIN.prozent}\u202f%`, dazu: `auf die ersten ${START_GUTSCHEIN.monate} Monate`, fuer: "Für neue Firmen, Plus und Ultra, bei monatlicher Zahlung.", taste: "Gutschein sichern",
  code: START_GUTSCHEIN.code, href: `/gutschein/${START_GUTSCHEIN.code}`, qr: signQr(`${SITE_URL}/gutschein/${START_GUTSCHEIN.code}`),
};

const BAUSTEINE: Stein[] = [
  { m: "rundgang", h: "Rundgang mit Fotos", p: "Bereich abhaken, Foto dazu. Am Ende steht der Bericht." },
  { m: "schicht", h: "Fast ohne Text", p: "Ein Hinweis zum Schichtstart, eine Taste zum Starten." },
  { m: "zettel", h: "Stundenzettel und Lohn-Export", p: "Zeiten stehen von selbst im Stundenzettel. Du gibst sie frei, dann sind sie fertig fürs Lohnbüro." },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebPage",
      "@id": `${SITE_URL}/reinigung`,
      name: `Für Reinigungsbetriebe — ${BRAND.name}`,
      url: `${SITE_URL}/reinigung`,
      inLanguage: "de",
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: { "@id": `${SITE_URL}/#app` },
    },
    {
      "@type": "Service",
      name: "Schichtplanung und Zeitnachweis für Reinigungsbetriebe",
      serviceType: "BusinessApplication",
      provider: { "@id": `${SITE_URL}/#organization` },
      areaServed: ["DE", "AT", "CH"],
      audience: { "@type": "BusinessAudience", audienceType: "Gebäudereinigung" },
    },
  ],
};

/** Reinigung (Stefan, 31.12.2026: „zu viel Inhalt auf der Seite"): die beschlagene Scheibe mit dem Gutschein, drei Bausteine, das Telefon des Teams. Mehr nicht; Wechsel, Gebäudereinigung und Büro haben eigene Seiten. */
export default function ReinigungPage() {
  return (
    <Seite krume={["/reinigung", "Für Reinigungsfirmen"]} ld={jsonLd}>
      <Kopf h1="Geplant. Gestartet." grau="Nachgewiesen." satz="Putzpläne, Rundgänge und Zeiten: eine App für deinen ganzen Betrieb, vom ersten Objekt bis zum Stundenzettel." tasten={[["/register?von=reinigung", "Kostenlos starten"], ["/ablauf", "So funktioniert es"]]}>
        <Wisch foto="/photos/gross/fenster-reinigung-1.webp" texte={["Fenster fertig", "Kita Sonnenhof, 10:04, Foto dazu"]} gutschein={GUTSCHEIN} />
      </Kopf>
      <Teil h="Gebaut für" hell="den Reinigungs-Alltag." grau>
        <Mosaik steine={BAUSTEINE} lang="de" />
      </Teil>
      <Teil h="Die App am Handy." hell="Nicht mehr, als es braucht.">
        <div className={s.regal} data-weiss>
          {[["schicht", "Heute", "Die laufende Schicht mit Zeit, Weg und Pause."], ["tag", "Plan", "Einsätze mit Ort und Zeit, auch ohne Rückfrage im Büro."], ["objekte", "Objekte", "Zugang, Bereiche und Besonderheiten je Objekt."], ["zettel", "Meine Stunden", "Alle Zeiten des Monats, Pausen schon abgezogen."]].map(([k, h, p]) => (
            <article key={k}><h3>{h}</h3><p>{p}</p><div aria-hidden><Iphone src={`/media/neu/app/handy-${k}.webp?v=6`} /></div></article>
          ))}
        </div>
      </Teil>
    </Seite>
  );
}
