import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import SiteNav from "@/components/SiteNav";
import DachMap from "@/components/DachMap";
import SiteChat from "@/components/SiteChat";
import { SiteFooter, siteScopeClass } from "@/components/SiteChrome";
import { SITE_URL } from "@/lib/siteurl";

/**
 * Unternehmen (Stefan, 17.12.2026): wer Stundello baut, wie wir arbeiten, woher wir kommen.
 * Aufbau wie die Unternehmensseite von Forma SI (Grundsätze, Weg, Überblick, Ablauf, Team), nur für Stundello.
 * Bilder aus demselben Bestand (public/images). Texte deutsch; nur belegte Angaben
 * (Kontaktseite, Impressum, Forma SI). Keine erfundenen Zahlen.
 */
export const metadata: Metadata = {
  title: `Unternehmen — ${BRAND.name}`,
  description: "Wer hinter Stundello steht: ein festes Team aus Bayern, das Software für Schichtplanung in der Gebäudereinigung entwickelt und selbst betreut. Daten in Deutschland.",
  alternates: { canonical: "/unternehmen" },
  openGraph: {
    type: "website",
    url: "/unternehmen",
    siteName: BRAND.name,
    title: `Unternehmen — ${BRAND.name}`,
    description: "Wer hinter Stundello steht: ein inhabergeführtes Team aus Bayern, das Schichtplanung für Reinigungsfirmen entwickelt und betreut.",
    images: [{ url: "/og-stundello.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const GRUND = [
  { n: "01", ic: "team", t: "Persönliche Betreuung", p: "Entwicklung und Betreuung verantworten Stefan Dirnberger und Ramon Dehner persönlich. Anfragen landen nicht im Callcenter, sondern direkt bei den Verantwortlichen." },
  { n: "02", ic: "freigabe", t: "Nichts ohne dein Ja", p: "Aven schlägt vor, prüft Konflikte und wartet. Erst deine Freigabe macht einen Plan gültig." },
  { n: "03", ic: "schluessel", t: "Daten in Deutschland", p: "Gehostet in Frankfurt, verarbeitet nach DSGVO. Löschen geht jederzeit." },
  { n: "04", ic: "zauber", t: "Kostenlos anfangen", p: "Der Einstieg ist kostenlos und ohne Demo-Termin möglich. Berechnet wird nur, wer im Einsatz arbeitet." },
];

const WEG = [
  { j: "2018", t: "Entdecken", p: "Die ersten Websites und Software-Projekte für Betriebe." },
  { j: "2026", t: "Gründen", p: "Aus den Projekten wird Forma SI, gegründet am 1. Oktober 2026 in Bayern." },
  { j: "Heute", t: "Stundello", p: "Schichtplanung, Zeiten und Kontrolle für Reinigungsfirmen, als Web-App und als App fürs Handy." },
];

const ABLAUF = [
  { n: "1", t: "Starten", p: "Konto anlegen und das erste Objekt eintragen." },
  { n: "2", t: "Mitnehmen", p: "Team, Objekte und Pläne aus der alten App oder aus Excel einlesen lassen." },
  { n: "3", t: "Planen", p: "Ein Satz an Aven genügt. Der Plan steht, sobald du freigibst." },
  { n: "4", t: "Bleiben", p: "Wir entwickeln weiter. Updates sind in jedem Tarif enthalten." },
];

const FAKTEN: [string, string][] = [
  ["Produkt", "Stundello"],
  ["Anbieter", "Forma SI"],
  ["Gründer", "Stefan Dirnberger"],
  ["Erfahrung", "seit 2018 in Web und Software"],
  ["Sitz", "Bayern"],
  ["Für wen", "Reinigungsfirmen und Betriebe mit wechselnden Einsatzorten"],
  ["Hosting", "Frankfurt, Deutschland"],
];

const BAND: [string, string][] = [
  ["Bayern", "Sitz und Team"],
  ["Seit 2018", "Web und Software"],
  ["Frankfurt", "Daten in Deutschland"],
  ["Inhabergeführt", "Entwicklung und Betreuung"],
];

const TEAM = [
  { name: "Stefan Dirnberger", rolle: "Gründer und Inhaber — Konzeption und Produktentwicklung", src: "/images/stefan-480w.webp", pos: "50% 22%" },
  { name: "Ramon Dehner", rolle: "Leitung Kundenbetreuung und technischer Support", src: "/images/ramon-960w.webp", pos: "50% 30%" },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "AboutPage",
  "@id": `${SITE_URL}/unternehmen`,
  name: `Unternehmen — ${BRAND.name}`,
  url: `${SITE_URL}/unternehmen`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#organization` },
};

export default function UnternehmenPage() {
  return (
    <div className={siteScopeClass}>
      <main className="w-full">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <SiteNav infoBar />
        <div className="un mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10">
          <section className="un-kopf">
            <div className="un-kopf-tx">
              <h1>Das Unternehmen hinter Stundello. <span>Aus Bayern.</span></h1>
              <p className="un-lead">Stundello ist die Software für Schichtplanung, Zeiterfassung und Kontrolle in der Gebäudereinigung. Entwickelt und betreut von einem festen Team in Bayern, mit einem persönlichen Ansprechpartner für deinen Betrieb.</p>
              <a href="#team" className="un-koepfe" aria-label="Das Team">
                <span className="un-kreise">
                  {TEAM.map((p) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={p.name} src={p.src} alt="" width={96} height={96} style={{ objectPosition: p.pos }} />
                  ))}
                </span>
                <span className="un-koepfe-tx"><b>Stefan und Ramon</b>Gründer und Leitung von Stundello — persönlich ansprechbar für deinen Betrieb.</span>
              </a>
              <div className="un-acts">
                <Link href="/kontakt" className="site-btn inline-flex h-12 items-center rounded-full px-6 text-[15px] font-bold">Mit uns sprechen</Link>
                <a href="#team" className="site-arrow-link">Das Team <span aria-hidden>→</span></a>
              </div>
            </div>
            <DachMap className="un-dach" />
          </section>

          <ul className="un-band" aria-label="Auf einen Blick">
            {BAND.map(([a, b]) => (<li key={a}><b>{a}</b><span>{b}</span></li>))}
          </ul>

          <section className="un-sek un-rein un-grund">
            <h2>Wie wir arbeiten. <span>Vier Grundsätze.</span></h2>
            <div className="un-grid4">
              {GRUND.map((g) => (
                <article key={g.n} className="un-karte">
                  <span className="un-kopfzeile">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/icons3d/bunt/${g.ic}.png`} alt="" width={44} height={44} loading="lazy" /></span>
                  <h3>{g.t}</h3>
                  <p>{g.p}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="un-sek un-story un-rein">
            <div className="un-story-bild">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/images/stefan-480w.webp" alt="Stefan Dirnberger, Gründer von Stundello" width={480} height={480} loading="lazy" />
              <span><b>Stefan Dirnberger</b>Gründer und Inhaber</span>
            </div>
            <div className="un-story-tx">
              <h2>Hallo, wir sind Stundello.</h2>
              <p>Wir kommen aus der Auftragsarbeit für Betriebe und haben gesehen, wie viel Zeit Reinigungsfirmen mit Zetteln, Listen und Rückfragen verlieren. Daraus ist Stundello entstanden.</p>
              <p>Heute ist Stundello ein Produkt von Forma SI. Entwicklung und Betreuung verantworten Stefan Dirnberger und Ramon Dehner persönlich. Wer anruft oder schreibt, landet direkt bei uns.</p>
              <p>Die Daten liegen in Frankfurt. Der Einstieg ist kostenlos und ohne Demo-Termin möglich.</p>
            </div>
          </section>

          <section className="un-sek un-reise un-rein">
            <h2>Unsere Reise bisher.</h2>
            <ol className="un-zeit">
              {WEG.map((w) => (
                <li key={w.j}>
                  <span className="un-jahr">{w.j}</span>
                  <div><h3>{w.t}</h3><p>{w.p}</p></div>
                </li>
              ))}
            </ol>
          </section>

          <section className="un-sek un-zwei un-rein">
            <div>
              <h2>Das Unternehmen <span>im Überblick.</span></h2>
              <p className="un-text">Stundello ist ein Produkt von Forma SI. Wir kommen aus der Auftragsarbeit für Betriebe und haben gesehen, wie viel Zeit Reinigungsfirmen mit Zetteln, Listen und Rückfragen verlieren. Daraus ist Stundello entstanden.</p>
            </div>
            <dl className="un-fakten">
              {FAKTEN.map(([k, v]) => (
                <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
              ))}
              <div><dt>Kontakt</dt><dd><Link href="/kontakt">Zur Kontaktseite</Link></dd></div>
            </dl>
          </section>

          <section className="un-sek un-rein un-ablauf">
            <h2>So läuft es ab. <span>Vom Start bis zum Alltag.</span></h2>
            <div className="un-grid4">
              {ABLAUF.map((a) => (
                <article key={a.n} className="un-schritt">
                  <span className="un-zahl" aria-hidden>{a.n}</span>
                  <h3>{a.t}</h3>
                  <p>{a.p}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="un-sek un-rein" id="team">
            <h2>Das Team.</h2>
            <div className="un-team3">
              {TEAM.map((p) => (
                <article key={p.name} className="un-mensch">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.src} alt={`${p.name}, ${p.rolle}`} width={240} height={240} loading="lazy" style={{ objectPosition: p.pos }} />
                  <h3>{p.name}</h3>
                  <p>{p.rolle}</p>
                </article>
              ))}
            </div>
            <p className="un-netzzeile">Design sowie Texte, Foto und Video kommen aus unserem Netzwerk, wenn ein Thema es braucht.</p>
          </section>

          <section className="un-sek un-ende un-rein">
            <h2>Lern uns kennen. <span>Oder fang einfach an.</span></h2>
            <div className="un-acts">
              <Link href="/register?von=unternehmen" className="site-btn inline-flex h-12 items-center rounded-full px-6 text-[15px] font-bold">Kostenlos starten</Link>
              <Link href="/kontakt" className="site-arrow-link">Mit uns sprechen <span aria-hidden>→</span></Link>
            </div>
          </section>

          <SiteFooter />
        </div>
      </main>
      <SiteChat />
    </div>
  );
}
