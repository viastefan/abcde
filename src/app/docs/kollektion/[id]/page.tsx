import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { ALL_DOC_PAGES, DOC_GROUPS, pageSearchText } from "@/lib/docs";
import DocsAsk from "@/components/site/DocsAsk";
import DocsSearch from "@/components/site/DocsSearch";

const ICO: Record<string, string> = {
  start: "home", aven: "chat", umzug: "dokumente", alltag: "aufgaben", planung: "kalender",
  marktplatz: "objekte", betrieb: "team", technik: "schluessel", hilfe: "glocke",
};

export function generateStaticParams() {
  return DOC_GROUPS.map((g) => ({ id: g.id }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const group = DOC_GROUPS.find((g) => g.id === id);
  if (!group) return { title: `Docs — ${BRAND.name}` };
  return {
    title: `${group.title} — ${BRAND.name} Docs`,
    description: group.blurb,
    alternates: { canonical: `/docs/kollektion/${group.id}` },
  };
}

/**
 * Kollektions-Seite wie im Hilfe-Center (Stefan, 21.12.2026): große Icon-Kachel
 * (hell: heller Systemton, dunkel: Navy),
 * daneben Titel und ein Satz Beschreibung, darunter die Artikel als ruhige Zeilen
 * (fetter Titel, grauer Teaser, Chevron) — Abstände statt Linien, keine grauen Flächen.
 */
export default async function DocsKollektionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const group = DOC_GROUPS.find((g) => g.id === id);
  if (!group) notFound();

  const index = ALL_DOC_PAGES.map((x) => ({ slug: x.slug, title: x.title, group: x.group.title, intro: x.intro, text: pageSearchText(x) }));

  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="dn-koll">
        <nav aria-label="Brotkrumen" className="dh-crumb">
          <Link href="/docs">Alle Kollektionen</Link>
          <span aria-hidden>›</span>
          <span aria-current="page">{group.title}</span>
        </nav>

        <div className="dn-koll-head">
          <span className="dn-koll-ic">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/icons3d/dunkel/${ICO[group.id] ?? "home"}.png`} alt="" width={58} height={58} draggable={false} />
          </span>
          <div className="dn-koll-tx">
            <h1 className="dn-koll-h1">{group.title}</h1>
            <p className="dn-koll-sub">{group.blurb}</p>
          </div>
        </div>

        <div className="dn-rows">
          {group.pages.map((p) => (
            <Link key={p.slug} href={`/docs/${p.slug}`} className="dn-row">
              <span className="dn-row-tx">
                <span className="dn-row-t">{p.title}</span>
                <span className="dn-row-b">{p.intro}</span>
              </span>
              <svg className="dn-row-ch" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 6l6 6-6 6" /></svg>
            </Link>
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
