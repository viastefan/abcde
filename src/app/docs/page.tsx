import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { ALL_DOC_PAGES, DOC_GROUPS, pageSearchText } from "@/lib/docs";
import DocsAsk from "@/components/site/DocsAsk";
import DocsSearch, { DocsSearchButton } from "@/components/site/DocsSearch";

export const metadata: Metadata = {
  title: `Docs — ${BRAND.name}`,
  description:
    "Die Stundello-Dokumentation: Erste Schritte, Aven, Umzug, Planung, Marktplatz, Betrieb und Hilfe bei Problemen, kurz und ehrlich erklärt.",
  alternates: { canonical: "/docs" },
};

/**
 * Docs-Start im Stil eines Hilfe-Centers (Stefan, 16.12.2026): große Suche,
 * darunter alle Kollektionen als Karten mit ihren Artikeln.
 */
export default function DocsPage() {
  const index = ALL_DOC_PAGES.map((x) => ({ slug: x.slug, title: x.title, group: x.group.title, intro: x.intro, text: pageSearchText(x) }));
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="dh-home">
        <h1 className="dh-home-h">
          Wie können wir <span>helfen?</span>
        </h1>
        <DocsSearchButton className="dh-home-search" label="Docs durchsuchen" />
        <p className="dh-home-n">{ALL_DOC_PAGES.length} Artikel in {DOC_GROUPS.length} Kollektionen</p>

        <div className="dh-cards">
          {DOC_GROUPS.map((g) => (
            <section key={g.id} id={g.id} className="dh-card">
              <h2><Link href={`/docs/${g.pages[0].slug}`}>{g.title}</Link></h2>
              <p>{g.blurb}</p>
              <ul>
                {g.pages.map((p) => (
                  <li key={p.slug}><Link href={`/docs/${p.slug}`}>{p.title}</Link></li>
                ))}
              </ul>
              <small>{g.pages.length} Artikel</small>
            </section>
          ))}
        </div>

        <DocsAsk />
      </main>
      <DocsSearch index={index} />
      <SiteFooter />
      <SiteChat />
    </div>
  );
}
