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

const ICO: Record<string, string> = {
  start: "home", aven: "chat", umzug: "dokumente", alltag: "aufgaben", planung: "kalender",
  marktplatz: "objekte", betrieb: "team", technik: "schluessel", hilfe: "glocke",
};

/**
 * Docs-Start im neuen Stil (Stefan, 17.12.2026): zweifarbige Überschrift, große Suche,
 * Kollektionen als ruhige Flächen mit 3D-Icon, Artikel als Liste, keine Linien.
 */
export default function DocsPage() {
  const index = ALL_DOC_PAGES.map((x) => ({ slug: x.slug, title: x.title, group: x.group.title, intro: x.intro, text: pageSearchText(x) }));
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="dn-home">
        <h1 className="dn-h1">
          Wie können wir <span>helfen?</span>
        </h1>
        <DocsSearchButton className="dn-search" label="Docs durchsuchen" />
        <p className="dn-n">{ALL_DOC_PAGES.length} Artikel in {DOC_GROUPS.length} Kollektionen</p>

        <div className="dn-grid">
          {DOC_GROUPS.map((g) => (
            <section key={g.id} id={g.id} className="dn-tile">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="dn-ic-h" src={`/icons3d/${ICO[g.id] ?? "home"}.png`} alt="" width={72} height={72} draggable={false} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="dn-ic-d" src={`/icons3d/dunkel/${ICO[g.id] ?? "home"}.png`} alt="" width={72} height={72} draggable={false} loading="lazy" />
              <h2 className="dn-t"><Link href={`/docs/${g.pages[0].slug}`}>{g.title}</Link></h2>
              <p className="dn-b">{g.blurb}</p>
              <ul>
                {g.pages.map((p) => (
                  <li key={p.slug}><Link href={`/docs/${p.slug}`}>{p.title}</Link></li>
                ))}
              </ul>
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
