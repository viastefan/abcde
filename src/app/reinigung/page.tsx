import Iphone from "@/components/site/Iphone";
import Mosaik, { type Stein } from "@/components/neu/Motive";
import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import { Buehne, Kopf, Mehr, Seite, Teil, seite as s } from "@/components/neu/Seite";
import NeuRechner from "@/components/neu/NeuRechner";
import Wisch from "@/components/neu/Wisch";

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

const BAUSTEINE: Stein[] = [
  { m: "monat", b: 3, h: "Putzpläne je Objekt", p: "Einmal anlegen, was wann wo geputzt wird — die Einsätze und Aufgaben entstehen von selbst, Woche für Woche." },
  { m: "rundgang", b: 3, h: "Rundgang mit Foto-Bericht", p: "Objekt ablaufen, Bereiche abhaken, Fotos dazu — der fertige Bericht geht an dich und auf Wunsch an den Kunden." },
  { m: "kunde", h: "Auftraggeber kontrollieren mit", p: "Deine Kunden sehen ihre Objekte und dokumentieren eigene Kontrollen — Qualität wird sichtbar, statt behauptet." },
  { m: "schicht", h: "Fast ohne Text für die Putzfeen", p: "Ein Hinweis zum Schichtstart, ein Klick zum Starten. Kein Handbuch, keine Schulung, keine Zettel." },
  { m: "zettel", h: "Stundenzettel und Lohn-Export", p: "Zeiten stehen automatisch im Stundenzettel. Der Lohn-Export mit Zuschlägen bereitet alles fürs Lohnbüro vor, aufgeschlüsselt und versandfertig." },
  { m: "objekte", b: 6, quer: true, h: "Gebäudereinigung", p: "Ein ganzer Tag im Betrieb, jede Art von Objekt und die Regeln, die du kennen solltest.", href: "/gebaeudereinigung" },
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
  return (
    <Seite ld={jsonLd}>
      <Kopf h1="Geplant. Gestartet." grau="Nachgewiesen." satz="Putzpläne, Rundgänge und Zeiten: eine App für deinen ganzen Betrieb, vom ersten Objekt bis zum Stundenzettel." tasten={[["/register?von=reinigung", "Kostenlos starten"], ["/ablauf", "So funktioniert es"]]}>
        <Wisch foto="/photos/gross/fenster-reinigung-1.webp" texte={["Fenster fertig", "Kita Sonnenhof, 10:04, Foto dazu"]} />
      </Kopf>
      <Teil h="Gebaut für" hell="den Reinigungs-Alltag." grau>
        <Mosaik steine={BAUSTEINE} />
      </Teil>
      <Teil h="Was dein Team sieht." hell="Nicht mehr, als es braucht.">
        <div className={s.regal} data-weiss>
          {[["schicht", "Heute", "Der nächste Einsatz mit Weg, Uhrzeit und einer großen Taste."], ["tag", "Plan", "Wer wann wo arbeitet, auch ohne Rückfrage im Büro."], ["objekte", "Objekte", "Zugang, Bereiche und Besonderheiten je Objekt."], ["zettel", "Meine Stunden", "Alle Zeiten des Monats, Pausen schon abgezogen."]].map(([k, h, p]) => (
            <article key={k}><h3>{h}</h3><p>{p}</p><div aria-hidden><Iphone src={`/media/neu/app/handy-${k}.webp?v=6`} /></div></article>
          ))}
        </div>
      </Teil>
      <Teil h="Und im Büro" hell="hast du alles im Blick." grau><Buehne hoch><NeuRechner titel="Die App am Rechner" /></Buehne></Teil>
      <Teil h="Bisher ein anderes Tool im Einsatz?" hell="Schick uns deinen heutigen Plan." p="Im Wechsel-Check zeigen wir dir, wie er in Stundello aussieht, und richten die ersten Objekte mit dir ein. Kostenlos.">
        <Mehr links={[["/wechsel", "So läuft der Wechsel"], ["/vergleich", "Zum Vergleich"], ["/sicherheit", "Sicherheit und Garantie"], ["/preise", "Preise"]]} />
      </Teil>
    </Seite>
  );
}
