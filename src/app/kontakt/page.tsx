import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import SiteNav from "@/components/SiteNav";
import SiteChat from "@/components/SiteChat";
import { SiteFooter, siteScopeClass } from "@/components/SiteChrome";
import { KontaktAnliegen, KontaktHeroButtons } from "@/components/KontaktActions";

const SITE_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app").replace(/\/$/, "");

export const metadata: Metadata = {
  title: `Kontakt — ${BRAND.name}`,
  description:
    "Schreib uns im Chat: Stefan und Ramon antworten persönlich — zu App, Team und Firma. Oder starte direkt kostenlos und teste Schifta selbst.",
  alternates: { canonical: "/kontakt" },
  openGraph: {
    type: "website",
    url: "/kontakt",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Kontakt — ${BRAND.name}`,
    description: "Persönlich statt Warteschleife: der Chat mit Stefan & Ramon.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const FACES = [
  { name: "Stefan", src: "/images/stefan-480w.webp", pos: "50% 25%" },
  { name: "Ramon", src: "/images/team-hardware-480w.webp", pos: "50% 30%" },
] as const;

const FAKTEN = [
  { title: "Daten in Deutschland.", text: "Gehostet in Frankfurt, verarbeitet nach DSGVO. Löschen geht jederzeit." },
  { title: "Echte Menschen.", text: "Stefan baut Schifta, Ramon betreut die Firmen. Kein Callcenter dazwischen." },
  { title: "Prüfsicher.", text: "Jede Zeit und jede Kontrolle ist verkettet protokolliert.", href: "/sicherheit" },
];

const SCHRITTE = [
  { n: "1", title: "Anliegen wählen", text: "Ein Tipp genügt, der Chat weiß dann, worum es geht." },
  { n: "2", title: "Kurz vorstellen", text: "Name und wie wir dich erreichen, Mail oder Telefon." },
  { n: "3", title: "Wir melden uns", text: "Persönlich und ohne Verkaufsdruck. Meist am selben Tag." },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "ContactPage",
  "@id": `${SITE_URL}/kontakt`,
  name: `Kontakt — ${BRAND.name}`,
  url: `${SITE_URL}/kontakt`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#organization` },
};

/**
 * Kontakt im neuen Website-Design (Stefan, 13.12.2026): dieselbe Kette
 * wie die Startseite — SiteNav, große linke Headline, ruhige Flächen,
 * höchstens eine Haupttaste je Abschnitt, keine Kicker und keine Linien.
 */
export default function KontaktPage() {
  return (
    <div className={siteScopeClass}>
      <main className="w-full">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <SiteNav />

        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8 lg:px-10">
          <section className="pb-16 pt-32 sm:pb-24 sm:pt-40">
            <span className="flex -space-x-3">
              {FACES.map((f) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={f.name}
                  src={f.src}
                  alt={f.name}
                  width={96}
                  height={96}
                  className="h-16 w-16 rounded-full object-cover ring-4 ring-paper sm:h-[76px] sm:w-[76px]"
                  style={{ objectPosition: f.pos }}
                />
              ))}
            </span>
            <h1 className="mt-8 max-w-3xl">Schreib uns. Wir antworten selbst.</h1>
            <p className="mt-5 max-w-xl text-[18px] leading-[1.5] text-soft">
              Hinter Schifta stehen Stefan und Ramon. Keine Hotline, kein Ticket. Du schreibst, wir antworten.
            </p>
            <KontaktHeroButtons />
          </section>

          <section className="py-16 sm:py-24">
            <h2 className="max-w-3xl">Worum geht es?</h2>
            <KontaktAnliegen />
          </section>

          <section className="py-16 sm:py-24">
            <h2 className="max-w-3xl">So läuft der Chat.</h2>
            <div className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
              {SCHRITTE.map((s) => (
                <div key={s.n}>
                  <div aria-hidden className="font-bold leading-none tracking-tight tabular-nums" style={{ fontSize: 56, opacity: 0.22 }}>{s.n}</div>
                  <h3 className="mt-4">{s.title}</h3>
                  <p className="mt-2 text-soft">{s.text}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="py-16 sm:py-24">
            <h2 className="max-w-3xl">Worauf du dich verlassen kannst.</h2>
            <div className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
              {FAKTEN.map((f) => (
                <div key={f.title}>
                  <h3>{f.title}</h3>
                  <p className="mt-2 text-soft">{f.text}</p>
                  {f.href && (
                    <Link href={f.href} className="mt-3 inline-flex text-[15px] font-bold transition hover:opacity-70">
                      So sichern wir das →
                    </Link>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="py-20 text-center sm:py-32">
            <h2 className="mx-auto max-w-3xl">Oder erst selbst testen.</h2>
            <p className="mx-auto mt-4 max-w-md text-[17px] leading-[1.5] text-soft">
              Schifta startet kostenlos im Browser. Oft beantwortet das die meisten Fragen schon.
            </p>
            <Link
              href="/register?von=kontakt"
              className="site-btn mt-10 inline-flex h-12 items-center rounded-full px-7 text-[16px] font-bold transition"
            >
              Kostenlos starten
            </Link>
          </section>

          <SiteFooter />
        </div>
      </main>
      <SiteChat />
    </div>
  );
}
