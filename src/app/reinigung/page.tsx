import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import { Buehne, Karten, Kopf, Mehr, Seite, Teil, seite as s } from "@/components/neu/Seite";
import NeuRechner from "@/components/neu/NeuRechner";
import Wisch from "@/components/neu/Wisch";
import type { CSSProperties } from "react";

export const metadata: Metadata = {
  title: `Für Reinigungsbetriebe — ${BRAND.name}`,
  description:
    "Stundello für Reinigungsbetriebe: Putzpläne je Objekt, Rundgänge mit Foto-Bericht, Kontrollen durch Auftraggeber, Stundenzettel ohne Zettelwirtschaft. Kostenlos starten.",
  alternates: { canonical: "/reinigung" },
  openGraph: {
    type: "website",
    url: "/reinigung",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Für Reinigungsbetriebe — ${BRAND.name}`,
    description:
      "Putzpläne, Rundgänge, Zeiten — eine App für deinen ganzen Reinigungsbetrieb.",
    images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const blocks = [
  {
    ic: "kalender",
    title: "Putzpläne je Objekt",
    text: "Einmal anlegen, was wann wo geputzt wird — die Einsätze und Aufgaben entstehen von selbst, Woche für Woche.",
  },
  {
    ic: "rundgang",
    title: "Rundgang mit Foto-Bericht",
    text: "Objekt ablaufen, Bereiche abhaken, Fotos dazu — der fertige Bericht geht an dich und auf Wunsch an den Kunden.",
  },
  {
    ic: "kontrolle",
    title: "Auftraggeber kontrollieren mit",
    text: "Deine Kunden sehen ihre Objekte und dokumentieren eigene Kontrollen — Qualität wird sichtbar, statt behauptet.",
  },
  {
    ic: "wischmop",
    title: "Fast ohne Text für die Putzfeen",
    text: "Ein Hinweis zum Schichtstart, ein Klick zum Starten. Kein Handbuch, keine Schulung, keine Zettel.",
  },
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
      areaServed: "DE",
      audience: { "@type": "BusinessAudience", audienceType: "Gebäudereinigung" },
    },
  ],
};

/** Reinigung im neuen Stil (Stefan, 31.12.2026): die beschlagene Scheibe zum Wischen, fünf Bausteine, das Telefon des Teams, das Büro am Rechner, der Wechsel. */
export default function ReinigungPage() {
  /* eslint-disable @next/next/no-img-element */
  return (
    <Seite ld={jsonLd}>
      <Kopf h1="Geplant. Gestartet." grau="Nachgewiesen." satz="Putzpläne, Rundgänge und Zeiten: eine App für deinen ganzen Betrieb, vom ersten Objekt bis zum Stundenzettel." tasten={[["/register?von=reinigung", "Kostenlos starten"], ["/ablauf", "So funktioniert es"]]}>
        <Wisch foto="/photos/gross/fenster-reinigung-1.webp" texte={["Fenster fertig", "Kita Sonnenhof, 10:04, Foto dazu"]} />
      </Kopf>
      <Teil h="Gebaut für" hell="den Reinigungs-Alltag." grau>
        <Karten karten={[...blocks.map((b) => ({ z: b.ic, h: b.title, p: b.text })), { z: "geld", h: "Stundenzettel und Lohn-Export", p: "Zeiten stehen automatisch im Stundenzettel. Der Lohn-Export mit Zuschlägen bereitet alles fürs Lohnbüro vor, aufgeschlüsselt und versandfertig." }, { z: "objekte", h: "Gebäudereinigung", p: "Ein ganzer Tag im Betrieb, jede Art von Objekt und die Regeln, die du kennen solltest.", href: "/gebaeudereinigung" }]} />
      </Teil>
      <Teil h="Was dein Team sieht." hell="Nicht mehr, als es braucht.">
        <div className={s.regal} data-weiss>
          {[["heute", "falte-1", "Heute", "Der nächste Einsatz mit Weg, Uhrzeit und einer großen Taste."], ["plan", "falte-3", "Mein Plan", "Alle eigenen Schichten, auch ohne Rückfrage im Büro."], ["objekte", "falte-2", "Objekte", "Zugang, Bereiche und Besonderheiten je Objekt."], ["team", "falte-4", "Team", "Wer heute da ist und wer vertritt."]].map(([k, b, h, p]) => (
            <article key={k}><div style={{ "--bild": `url(/media/gemalt/${b}.webp)` } as CSSProperties}><img src={`/media/neu/app/handy-${k}.webp?v=4`} width={780} height={1696} alt="" loading="lazy" decoding="async" /></div><h3>{h}</h3><p>{p}</p></article>
          ))}
        </div>
      </Teil>
      <Teil h="Und im Büro" hell="hast du alles im Blick." grau><Buehne bild="orbit" lage="70% 40%" hoch><NeuRechner titel="Die App am Rechner" /></Buehne></Teil>
      <Teil h="Bisher ein anderes Tool im Einsatz?" hell="Schick uns deinen heutigen Plan." p="Im Wechsel-Check zeigen wir dir, wie er in Stundello aussieht, und richten die ersten Objekte mit dir ein. Kostenlos.">
        <Mehr links={[["/wechsel", "So läuft der Wechsel"], ["/vergleich", "Zum Vergleich"], ["/sicherheit", "Sicherheit und Garantie"], ["/preise", "Preise"]]} />
      </Teil>
    </Seite>
  );
}
