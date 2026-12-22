import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { SbnFragen, SbnKopf, SbnMehr, SbnRahmen, faqLd } from "@/components/site/SeitenTeile";
import { SITE_URL } from "@/lib/siteurl";

/**
 * Vergleich (Stefan, 22.12.2026): warum Stundello für die Leitung besser ist als Zettel, Tabelle, Chatgruppe
 * und eine reine Zeiterfassung. Keine Aussagen über einzelne Anbieter, nur über Arbeitsweisen.
 * Alle Stundello-Aussagen stehen so auch auf /sicherheit, /datenschutz und der Startseite.
 */
const TITEL = `Stundello im Vergleich: besser als Zettel, Excel und Chatgruppe — ${BRAND.name}`;
const BESCHR = "Warum Reinigungsfirmen mit Stundello besser planen als mit Stundenzetteln, Excel und Chatgruppen: Zeiten vom Objekt, fälschungssicheres Protokoll, Lohn-Export und Aven als KI für die Leitung.";

export const metadata: Metadata = {
  title: TITEL,
  description: BESCHR,
  alternates: { canonical: "/vergleich" },
  openGraph: { type: "website", url: "/vergleich", locale: "de_DE", siteName: BRAND.name, title: TITEL, description: BESCHR, images: [{ url: "/og-stundello.png", width: 1200, height: 630, alt: BRAND.name }] },
};

const ZEILEN: [string, string, string][] = [
  ["Arbeitszeit", "Wird abends aus dem Kopf nachgetragen.", "Startet am Objekt, mit Standort bei Start und Ende."],
  ["Nachweis", "Ein Stundenzettel lässt sich nachträglich ändern.", "Jeder Eintrag hängt in einer Prüfkette. Jede Änderung bleibt sichtbar."],
  ["Dienstplan", "Liegt in einer Tabelle. Änderungen laufen über Anrufe und Chatgruppen.", "Ein Satz an Aven, du gibst frei. Das Team sieht den Plan in der App."],
  ["Ausfall", "Du telefonierst die Liste ab.", "Aven schlägt Ersatz vor und wartet auf dein Ja."],
  ["Monatsende", "Du suchst Stundenzettel zusammen und tippst sie ab.", "Stundenzettel und Lohn-Export sind vorbereitet, als PDF oder CSV."],
  ["Kontrolle", "Fotos und Mängel liegen im privaten Chat.", "Rundgänge, Fotos und Berichte stehen beim Objekt."],
  ["Daten", "Verteilt auf Handys, Ordner und Postfächer.", "An einem Ort, mit Zugriff nach Rollen und Download jederzeit."],
];

const GRUENDE: [string, string, string][] = [
  ["uhr", "Zeiten, die stimmen", "Die Zeit startet am Objekt. Freigegebene Zeiten lassen sich nicht still ändern, eine Korrektur ist ein eigener Vorgang mit Grund."],
  ["zauber", "Planen in einem Satz", "Aven legt Schichten an, prüft Konflikte und wartet. Erst deine Freigabe macht einen Plan gültig."],
  ["geld", "Lohn ohne Abtippen", "Der Lohn-Export entsteht aus freigegebenen Zeiten, mit Zuschlägen, als PDF oder CSV fürs Lohnbüro."],
  ["kontrolle", "Nachweis für Kunden", "Auftraggeber sehen nur ihre Objekte mit Kontrollen und Berichten."],
  ["team", "Ein Team, eine App", "Plan, Aufgaben und Chat an einem Ort. Mitarbeiter sehen ihre eigenen Zeiten und Aufgaben."],
  ["schluessel", "Daten offen gelegt", "Du siehst, wo Daten liegen und wer sie verarbeitet, und lädst alles herunter."],
];

const FRAGEN: [string, string][] = [
  ["Was macht Stundello besser als Stundenzettel auf Papier?", "Die Zeit startet am Objekt, mit Standort bei Start und Ende. Jeder Eintrag hängt in einer Prüfkette, sodass jede nachträgliche Änderung sichtbar bleibt. Am Monatsende sind Stundenzettel und Lohn-Export vorbereitet."],
  ["Reicht nicht eine Excel-Tabelle für den Dienstplan?", "Eine Tabelle zeigt den Plan, verteilt ihn aber nicht. In Stundello sagst du Aven in einem Satz, was sich ändert, gibst frei, und das Team sieht den Plan in der App."],
  ["Was unterscheidet Stundello von einer reinen Zeiterfassung?", "Stundello verbindet Zeiterfassung mit Dienstplan, Aufgaben, Rundgängen, Chat und Lohn-Export. Aven plant mit, ändert aber nichts ohne deine Bestätigung."],
  ["Kann ich meine Daten aus der alten App mitnehmen?", "Ja. Team, Objekte und Pläne lassen sich aus der alten App oder aus Excel einlesen."],
  ["Was kostet der Einstieg?", "Der Einstieg ist kostenlos und ohne Demo-Termin möglich. Berechnet wird nur, wer im Einsatz arbeitet."],
];

const jsonLd = [
  { "@context": "https://schema.org", "@type": "WebPage", "@id": `${SITE_URL}/vergleich`, name: TITEL, description: BESCHR, url: `${SITE_URL}/vergleich`, inLanguage: "de", isPartOf: { "@id": `${SITE_URL}/#website` }, about: { "@id": `${SITE_URL}/#app` } },
  faqLd(FRAGEN),
];

export default function VergleichPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <div className="sbn">
          <SbnKopf h1={<>Besser als Zettel, Excel und Chatgruppe.</>} text="Für die Leitung im Reinigungsbetrieb: was im Alltag bisher hakt und wie Stundello es löst.">
            <Link href="/register?von=vergleich" className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">Kostenlos starten</Link>
            <Link href="/wechsel" className="sbn-link">Wechsel zu Stundello</Link>
          </SbnKopf>

          <SbnRahmen>
            <div className="vgs-tab" role="table" aria-label="Bisher und mit Stundello">
              <div className="vgs-tr vgs-th" role="row"><span role="columnheader">Thema</span><span role="columnheader">Bisher</span><span role="columnheader"><i className="vg-s" aria-hidden />Mit Stundello</span></div>
              {ZEILEN.map(([a, b, c]) => (
                <div key={a} className="vgs-tr" role="row"><b role="cell">{a}</b><span role="cell" data-l="Bisher">{b}</span><span role="cell" data-l="Mit Stundello">{c}</span></div>
              ))}
            </div>
          </SbnRahmen>

          <section className="sbn-sek">
            <h2>Sechs Gründe für die Leitung.</h2>
            <div className="sbn-k3">
              {GRUENDE.map(([ic, t, p]) => (
                <article key={t} className="sbn-karte">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/icons3d/${ic}.png`} alt="" width={40} height={40} loading="lazy" />
                  <h3>{t}</h3><p>{p}</p>
                </article>
              ))}
            </div>
            <SbnMehr links={[["/sicherheit", "Sicherheit und Garantie"], ["/daten", "Wo deine Daten liegen"], ["/preise", "Preise"]]} />
          </section>

          <SbnFragen titel="Häufige Fragen zum Vergleich." fragen={FRAGEN} />
        </div>
        <CtaBand />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
