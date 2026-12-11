import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import KiFigur from "@/components/KiFigur";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  title: `KI in Schifta — Assistent, Konnektoren & MCP — ${BRAND.name}`,
  description:
    "Schifta per Sprache und Text steuern: Der eingebaute Assistent legt Einsätze und Berichte an. Und deine eigene KI — Claude, ChatGPT, Muse — verbindest du per MCP direkt mit deinen Firmendaten.",
  alternates: { canonical: "/ki" },
  openGraph: {
    type: "website",
    url: "/ki",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `KI in Schifta — ${BRAND.name}`,
    description:
      "Ein Satz genügt: Die KI plant, dokumentiert und berichtet — du bestätigst nur noch. Oder verbinde deine eigene KI per MCP.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const actions = [
  { title: "Einsätze & Schichten anlegen", text: "„Samstag, 9 bis 13 Uhr, Objekt Mitte“ — der Einsatz steht, das Team ist informiert." },
  { title: "Aufgaben erstellen", text: "Aus einem Satz wird eine Aufgabe mit Bereichen — zugewiesen und terminiert." },
  { title: "Mitarbeiter einladen", text: "Name und Mail genügen — die Einladung mit Zugang geht automatisch raus." },
  { title: "Berichte erstellen & senden", text: "Der Kunden-Bericht zum Objekt entsteht aus dem Protokoll und geht per Mail raus." },
  { title: "Team-Nachrichten schreiben", text: "Eine Ansage ans ganze Team oder an ein Objekt — ohne zweite App." },
  { title: "Abwesenheiten eintragen", text: "Urlaub und Krankmeldungen landen direkt in Planung und Kalender." },
];

const steps = [
  { nr: "1", title: "Token erzeugen", text: "In Schifta unter Einstellungen → „Verbinde deine KI“ ein Zugriffs-Token erstellen — es gilt nur für deine Firma und deine Rechte." },
  { nr: "2", title: "MCP-Adresse eintragen", text: "Die Adresse in deiner KI hinterlegen und das Token als Zugang eintragen. Widerrufbar jederzeit, mit einem Tipp." },
  { nr: "3", title: "Master-Prompt einfügen", text: "Ein Prompt bringt deiner KI bei, wie Schifta arbeitet — einmal einfügen, dann sprichst du einfach mit ihr über deine Firma." },
];

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebPage",
  "@id": `${SITE_URL}/ki`,
  name: `KI in Schifta — ${BRAND.name}`,
  url: `${SITE_URL}/ki`,
  inLanguage: "de",
  isPartOf: { "@id": `${SITE_URL}/#website` },
  about: { "@id": `${SITE_URL}/#app` },
};

export default function KiPage() {
  return (
    <div className={siteScopeClass}>
    <main className="mx-auto w-full max-w-6xl px-6 lg:px-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <SiteHeader />

      <PageHero
        media={
          <span className="mb-8 block">
            <KiFigur variante="blau" zustand="ruhig" className="h-24 w-24 sm:h-28 sm:w-28" />
          </span>
        }
        title={
          <>
            Sag es einfach. <span className="text-faint">Die KI macht den Rest.</span>
          </>
        }
        text="Ein Eingabefeld unten in der App — tippen oder sprechen genügt. Die KI legt Einsätze, Aufgaben und Berichte an und zeigt dir alles zur Bestätigung, bevor etwas gilt."
      />

      {/* Was die KI steuert */}
      <section className="mt-20 border-t border-divider pt-14 sm:mt-24">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Alles per Sprache & Text.</h2>
        <p className="mt-3 max-w-xl text-[16px] leading-[1.55] text-soft">
          Kein Menü-Wühlen: Du sagst, was passieren soll — Schifta führt es aus, mit deinen Rechten
          und erst nach deiner Bestätigung, wenn es zählt.
        </p>
        <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {actions.map((a) => (
            <article key={a.title} className="rounded-card p-7 ring-1 ring-line">
              <h3 className="text-section font-bold tracking-tight">{a.title}</h3>
              <p className="mt-2 text-[15px] leading-[1.55] text-soft">{a.text}</p>
            </article>
          ))}
        </div>
      </section>

      {/* Eigene KI verbinden */}
      <section className="mt-20 border-t border-divider pt-14 sm:mt-24">
        <h2 className="max-w-3xl text-3xl font-bold tracking-tight sm:text-4xl">
          Oder bring deine eigene KI mit.
        </h2>
        <p className="mt-3 max-w-xl text-[16px] leading-[1.55] text-soft">
          Schifta spricht MCP — den offenen Standard, mit dem KI-Werkzeuge sicher auf deine Daten
          zugreifen. Verbinde die KI, die du schon nutzt:
        </p>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          <article className="rounded-card p-8 ring-1 ring-line">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-fill">
              {/* Verifizierte Claude-Glyphe (Original-Asset, Terrakotta) */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/connectors/claude-glyph.png" alt="Claude" width={26} height={26} />
            </span>
            <h3 className="mt-6 text-headline font-bold tracking-tight">Claude</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              In Claude: Einstellungen → Connectors → eigenen Connector mit der MCP-Adresse anlegen.
            </p>
          </article>
          <article className="rounded-card p-8 ring-1 ring-line">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-fill text-[13px] font-bold tracking-tight">
              ChatGPT
            </span>
            <h3 className="mt-6 text-headline font-bold tracking-tight">ChatGPT</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              In ChatGPT: Einstellungen → Apps &amp; Connectors → MCP-Server mit der Adresse verbinden.
            </p>
          </article>
          <article className="rounded-card p-8 ring-1 ring-line">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-fill text-[13px] font-bold tracking-tight">
              Muse
            </span>
            <h3 className="mt-6 text-headline font-bold tracking-tight">Muse</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              In Muse: die MCP-Adresse als Server eintragen — deine KI arbeitet direkt in
              deinen Firmendaten.
            </p>
          </article>
        </div>

        <div className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
          {steps.map((s) => (
            <div key={s.nr} className="border-t-2 border-ink pt-6">
              <p className="text-[15px] font-bold tabular-nums text-faint">{s.nr}</p>
              <h3 className="mt-3 text-headline font-bold tracking-tight">{s.title}</h3>
              <p className="mt-2 text-[15px] leading-[1.55] text-soft">{s.text}</p>
            </div>
          ))}
        </div>

        <div className="mt-14 grid gap-4 md:grid-cols-2">
          <article className="rounded-card bg-primary-faint p-8">
            <h3 className="text-headline font-bold tracking-tight">Der Master-Prompt</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              Ein fertiger Prompt erklärt deiner KI alles über Schifta — Funktionen, Rechte,
              Abläufe. Du findest ihn in der App unter „Verbinde deine KI“, zum Kopieren bereit.
              Einfügen, und deine KI plant mit dir wie ein zweiter Admin.
            </p>
          </article>
          <article className="rounded-card p-8 ring-1 ring-line">
            <h3 className="text-headline font-bold tracking-tight">Dein Schlüssel, deine Kontrolle</h3>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              Wer einen eigenen Anthropic-Schlüssel hat, hinterlegt ihn serverseitig in Schifta —
              maskiert angezeigt, nie im Klartext, jederzeit löschbar. Tokens lassen sich einzeln
              widerrufen; jede KI-Aktion läuft mit deinen Rechten und wird protokolliert.
            </p>
          </article>
        </div>

        <p className="mt-10">
          <Link
            href="/register"
            className="text-[15px] font-semibold text-primary transition hover:text-primary/75"
          >
            Kostenlos starten und KI verbinden →
          </Link>
        </p>
      </section>

      <CtaBand
        title="Weniger tippen. Mehr schaffen."
        text="Starte kostenlos und sag Schifta einfach, was zu tun ist."
      />
      <SiteFooter />
    </main>
    <SiteChat />
    </div>
  );
}
