import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import SiteNav from "@/components/SiteNav";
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
  description: "Wer hinter Stundello steht: ein kleines Team aus Bayern, das Schichtplanung für Reinigungsfirmen baut und selbst betreut. Daten in Deutschland.",
  alternates: { canonical: "/unternehmen" },
  openGraph: {
    type: "website",
    url: "/unternehmen",
    siteName: BRAND.name,
    title: `Unternehmen — ${BRAND.name}`,
    description: "Wer hinter Stundello steht: ein kleines Team aus Bayern, das Schichtplanung für Reinigungsfirmen baut und selbst betreut.",
    images: [{ url: "/og-stundello.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const GRUND = [
  { n: "01", ic: "team", t: "Echte Menschen", p: "Stefan baut Stundello, Ramon betreut die Firmen, Kerstin kümmert sich um den Kundenservice. Keine Hotline, kein Ticket, kein Callcenter dazwischen." },
  { n: "02", ic: "freigabe", t: "Nichts ohne dein Ja", p: "Aven schlägt vor, prüft Konflikte und wartet. Erst deine Freigabe macht einen Plan gültig." },
  { n: "03", ic: "schluessel", t: "Daten in Deutschland", p: "Gehostet in Frankfurt, verarbeitet nach DSGVO. Löschen geht jederzeit." },
  { n: "04", ic: "zauber", t: "Kostenlos anfangen", p: "Du startest ohne Demo-Gespräch. Gezählt wird nur, wer im Einsatz arbeitet." },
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
  ["3 Menschen", "bauen und betreuen"],
];

const TEAM = [
  { name: "Stefan Dirnberger", rolle: "Gründer, Konzeption und Entwicklung", src: "/images/stefan-480w.webp", pos: "50% 22%" },
  { name: "Ramon", rolle: "Betreuung der Firmen und technischer Support", src: "/images/ramon-960w.webp", pos: "50% 30%" },
  { name: "Kerstin Gollnow", rolle: "Kundenservice", src: "/images/kerstin-800w.webp", pos: "50% 25%" },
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
              <h1>Das Team hinter Stundello. <span>Aus Bayern.</span></h1>
              <p className="un-lead">Wir bauen Schichtplanung für Reinigungsfirmen und betreuen sie selbst. Ein kleines Team, kurze Wege, ein fester Ansprechpartner.</p>
              <div className="un-acts">
                <Link href="/kontakt" className="site-btn inline-flex h-12 items-center rounded-full px-6 text-[15px] font-bold">Mit uns sprechen</Link>
                <a href="#team" className="site-arrow-link">Das Team <span aria-hidden>→</span></a>
              </div>
            </div>
            <div className="un-bilder" aria-hidden>
              <span className="un-platte" />
              {TEAM.slice(0, 2).map((p, i) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={p.name} src={p.src} alt="" width={480} height={600} className={`un-bild un-b${i}`} style={{ objectPosition: p.pos }} />
              ))}
              <span className="un-schild un-s0"><b>Stefan</b>baut Stundello</span>
              <span className="un-schild un-s1"><b>Ramon</b>betreut die Firmen</span>
            </div>
          </section>

          <ul className="un-band" aria-label="Auf einen Blick">
            {BAND.map(([a, b]) => (<li key={a}><b>{a}</b><span>{b}</span></li>))}
          </ul>

          <section className="un-sek un-rein">
            <h2>Wie wir arbeiten. <span>Vier Grundsätze.</span></h2>
            <div className="un-grid4">
              {GRUND.map((g) => (
                <article key={g.n} className="un-karte">
                  <span className="un-kopfzeile">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/icons3d/bunt/${g.ic}.png`} alt="" width={44} height={44} loading="lazy" /><span className="un-nr">{g.n}</span></span>
                  <h3>{g.t}</h3>
                  <p>{g.p}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="un-sek un-rein">
            <h2>Seit 2018. <span>Entdecken, gründen, Stundello.</span></h2>
            <ol className="un-weg">
              {WEG.map((w) => (
                <li key={w.j}>
                  <span className="un-jahr">{w.j}</span>
                  <h3>{w.t}</h3>
                  <p>{w.p}</p>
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

          <section className="un-sek un-rein">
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
            <h2>Das Team. <span>Menschen entscheiden, Aven hilft.</span></h2>
            <div className="un-team">
              {TEAM.map((p) => (
                <article key={p.name} className="un-person">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.src} alt={`${p.name}, ${p.rolle}`} width={480} height={600} loading="lazy" style={{ objectPosition: p.pos }} />
                  <div><h3>{p.name}</h3><p>{p.rolle}</p></div>
                </article>
              ))}
              <article className="un-person un-netz">
                <div><h3>Im Netzwerk</h3><p>Design sowie Texte, Foto und Video kommen aus unserem Netzwerk, wenn ein Thema es braucht.</p></div>
              </article>
            </div>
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
