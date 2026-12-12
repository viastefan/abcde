import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import ServiceSection from "@/components/ServiceSection";
import SiteChat from "@/components/SiteChat";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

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

/** Dieselben Bilder + Ausschnitte wie die Chat-Pille auf forma-si.de. */
const FACES = [
  { name: "Stefan", src: "/images/stefan-480w.webp", pos: "50% 25%" },
  { name: "Ramon", src: "/images/team-hardware-480w.webp", pos: "50% 30%" },
] as const;

const topics = [
  { title: "App testen", text: "Du willst Schifta sehen, bevor du startest? Wir zeigen dir den schnellsten Weg — oder du öffnest die Demo direkt in der App." },
  { title: "Frage zur App", text: "Etwas unklar — Funktion, Einrichtung, Wechsel? Frag im Chat, du bekommst eine Antwort von uns, nicht von einer Warteschleife." },
  { title: "Team & Firma", text: "Mehrere Kräfte, mehrere Objekte, ein Sonderfall? Erzähl uns davon — wir sagen ehrlich, ob Schifta passt." },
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

export default function KontaktPage() {
  return (
    <div className={siteScopeClass}>
    <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader />

      <PageHero
        media={
          <span className="mb-8 flex -space-x-3">
            {FACES.map((f) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={f.name}
                src={f.src}
                alt={f.name}
                width={96}
                height={96}
                className="h-16 w-16 rounded-full object-cover ring-4 ring-paper sm:h-20 sm:w-20"
                style={{ objectPosition: f.pos }}
              />
            ))}
          </span>
        }
        title={
          <>
            Schreib uns. <span className="text-faint">Wir antworten selbst.</span>
          </>
        }
        text="Hinter Schifta stehen Stefan und Ramon — keine Hotline, kein Ticket-System. Der Chat unten rechts auf jeder Seite bringt dich direkt zu uns."
      />

      <section className="mt-16 grid gap-4 sm:mt-20 md:grid-cols-3">
        {topics.map((t) => (
          <article key={t.title} className="rounded-card bg-fill p-8">
            <h2 className="text-headline font-bold tracking-tight">{t.title}</h2>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">{t.text}</p>
          </article>
        ))}
      </section>

      {/* Service & Vertrauen — bis 12.12.2026 Sektion der Startseite,
          mit dem 6-Abschnitte-Schnitt (Nr. 117) hierher gezogen. */}
      <ServiceSection />

      <section className="mt-16 rounded-card bg-primary-faint p-8 sm:mt-20 sm:p-12">
        <h2 className="max-w-xl text-3xl font-bold leading-[1.08] tracking-tight sm:text-4xl">
          So läuft der Chat
        </h2>
        <div className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
          <div className="border-t-2 border-ink pt-6">
            <p className="text-[15px] font-bold tabular-nums text-faint">1</p>
            <h3 className="mt-3 text-headline font-bold tracking-tight">Anliegen wählen</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              App testen, Frage zur App oder Team &amp; Firma — ein Tipp genügt.
            </p>
          </div>
          <div className="border-t-2 border-ink pt-6">
            <p className="text-[15px] font-bold tabular-nums text-faint">2</p>
            <h3 className="mt-3 text-headline font-bold tracking-tight">Name & Kontakt</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              Sag uns, wer du bist und wie wir dich erreichen — Mail oder Telefon.
            </p>
          </div>
          <div className="border-t-2 border-ink pt-6">
            <p className="text-[15px] font-bold tabular-nums text-faint">3</p>
            <h3 className="mt-3 text-headline font-bold tracking-tight">Wir melden uns</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              Ehrlich und persönlich — ohne Verkaufsdruck und ohne versprochene Wunderzeiten.
            </p>
          </div>
        </div>
      </section>

      <section className="flex flex-col items-center border-t border-divider py-16 text-center sm:py-24">
        <h2 className="max-w-2xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
          Oder erst selbst testen.
        </h2>
        <p className="mt-4 max-w-md text-[15px] leading-[1.55] text-soft">
          Schifta startet kostenlos im Browser — oft beantwortet das die meisten Fragen schon.
        </p>
        <Link
          href="/register"
          className="mt-10 rounded-full bg-primary px-9 py-4 text-base font-semibold text-white transition hover:bg-primary/85"
        >
          Kostenlos starten
        </Link>
        <p className="mt-5 text-[13px] font-medium text-faint">
          Kostenlos · Keine Kreditkarte · Direkt im Browser — ohne Download
        </p>
      </section>

      <SiteFooter />
    </main>
    <SiteChat />
    </div>
  );
}
