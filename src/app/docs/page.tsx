import { MARKET_ON } from "@/lib/market-switch";
import SiteIcon from "@/components/site/SiteIcon";
import SeitenLd from "@/components/site/SeitenLd";
import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { ALL_DOC_PAGES, DOC_GROUPS, pageSearchText } from "@/lib/docs";
import DocsKarten from "@/components/site/DocsKarten";
import DocsAsk from "@/components/site/DocsAsk";
import DocsSearch, { DocsSearchField } from "@/components/site/DocsSearch";

export const metadata: Metadata = {
  title: `Docs — ${BRAND.name}`,
  description:
    `Die Stundello-Dokumentation: Erste Schritte, Nello, Umzug, Planung, ${MARKET_ON ? "Marktplatz, " : ""}Betrieb und Hilfe bei Problemen, kurz und ehrlich erklärt.`,
  alternates: { canonical: "/docs" },
};

const ICO: Record<string, string> = {
  start: "home", aven: "nello", umzug: "dokumente", alltag: "aufgaben", planung: "kalender",
  marktplatz: "objekte", betrieb: "team", technik: "schluessel", hilfe: "glocke",
};

/**
 * Docs-Start wie ein Hilfe-Center (Stefan, 17.12.2026, Umbau 21.12.2026 nach OpenAI-Vorbild):
 * große Such-Pille, darunter „Alle Kollektionen" als ruhige Karten (Icon-Kachel links —
 * hell: heller Systemton, dunkel: Navy —, Titel und Teaser rechts), Artikel erst auf der Kollektions-Seite als ruhige Zeilen.
 */
export default function DocsPage() {
  const index = ALL_DOC_PAGES.map((x) => ({ slug: x.slug, title: x.title, group: x.group.title, intro: x.intro, text: pageSearchText(x) }));
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="dn-home">
        <SeitenLd pfad="/docs" name="Docs & Hilfe" />
        <h1 className="dn-h1">
          Wie können wir helfen?
        </h1>
        <p className="dn-n">{ALL_DOC_PAGES.length} Artikel in {DOC_GROUPS.length} Kollektionen</p>
        <DocsSearchField className="dn-search" label="Nach Artikeln suchen" />

        <h2 className="dn-sec">Alle Kollektionen</h2>
        <div className="dn-cols">
          {DOC_GROUPS.map((g) => (
            <Link prefetch={false} key={g.id} href={`/docs/kollektion/${g.id}`} className="dn-col">
              <span className="dn-col-ic">
                <SiteIcon name={ICO[g.id] ?? "home"} size={40} />
              </span>
              <span className="dn-col-tx">
                <span className="dn-col-t">{g.title}</span>
                <span className="dn-col-b">{g.blurb}</span>
                <span className="dn-col-n">{g.pages.length === 1 ? "1 Artikel" : `${g.pages.length} Artikel`}</span>
              </span>
            </Link>
          ))}
        </div>

        <h2 className="dn-sec">Oft gelesen</h2>
        <DocsKarten seiten={["erste-schritte", "schicht-starten", "plaene-mit-aven"].map((s) => ALL_DOC_PAGES.find((p) => p.slug === s)!).filter(Boolean)} />

        <DocsAsk />
      </main>
      <DocsSearch index={index} />
      <SiteFooter />
      <SiteChat />
    </div>
  );
}
