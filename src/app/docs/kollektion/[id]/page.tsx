import SiteIcon from "@/components/site/SiteIcon";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { ALL_DOC_PAGES, DOC_GROUPS, pageSearchText } from "@/lib/docs";
import DocsKarten from "@/components/site/DocsKarten";
import DocsAsk from "@/components/site/DocsAsk";
import DocsSearch from "@/components/site/DocsSearch";

const ICO: Record<string, string> = {
  start: "home", aven: "nello", umzug: "dokumente", alltag: "aufgaben", planung: "kalender",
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
          <Link prefetch={false} href="/docs">Hilfe</Link>
          <span aria-hidden>›</span>
          <span aria-current="page">{group.title}</span>
        </nav>
        <header className="dn-kopf2">
          <SiteIcon name={ICO[group.id] ?? "home"} size={56} />
          <h1>{group.title}</h1>
          <p>{group.blurb}</p>
        </header>
        <DocsKarten seiten={ALL_DOC_PAGES.filter((p) => p.group.id === group.id)} />

        <DocsAsk />
      </main>
      <DocsSearch index={index} />
      <SiteFooter />
      <SiteChat />
    </div>
  );
}
