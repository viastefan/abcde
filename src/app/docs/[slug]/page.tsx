import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { ALL_DOC_PAGES, DOC_GROUPS, DOCS_UPDATED, docDate, docPageBySlug, pageMarkdown, pageSearchText } from "@/lib/docs";
import { SITE_URL } from "@/lib/siteurl";
import DocsAsk from "@/components/site/DocsAsk";
import DocsSide from "@/components/site/DocsSide";
import DocsSearch from "@/components/site/DocsSearch";
import DocsCopy from "@/components/site/DocsCopy";

export function generateStaticParams() {
  return ALL_DOC_PAGES.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = docPageBySlug(slug);
  if (!page) return { title: `Docs — ${BRAND.name}` };
  return {
    title: `${page.title} — ${BRAND.name} Docs`,
    description: page.intro,
    alternates: { canonical: `/docs/${page.slug}` },
  };
}

/**
 * Docs-Seite (Muster: Festag-Docs): Navigation links (Gruppen +
 * Seiten, aktive Seite markiert), Artikel rechts, Weiter/Zurück
 * unten. Mobil steht die Navigation kompakt über dem Artikel.
 */
export default async function DocSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = docPageBySlug(slug);
  if (!page) notFound();
  const idx = ALL_DOC_PAGES.findIndex((p) => p.slug === slug);
  const prev = idx > 0 ? ALL_DOC_PAGES[idx - 1] : null;
  const next = idx < ALL_DOC_PAGES.length - 1 ? ALL_DOC_PAGES[idx + 1] : null;

  const index = ALL_DOC_PAGES.map((x) => ({ slug: x.slug, title: x.title, group: x.group.title, intro: x.intro, text: pageSearchText(x) }));
  const groups = DOC_GROUPS.map((g) => ({ id: g.id, title: g.title, pages: g.pages.map((x) => ({ slug: x.slug, title: x.title })) }));

  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="dh-main">
        <DocsSide groups={groups} active={slug} />
        <article className="dh-art">
          <nav aria-label="Brotkrumen" className="dh-crumb">
            <Link href="/docs">Alle Kollektionen</Link>
            <span aria-hidden>›</span>
            <Link href={`/docs/kollektion/${page.group.id}`}>{page.group.title}</Link>
            <span aria-hidden>›</span>
            <span aria-current="page">{page.title}</span>
          </nav>
          <h1 className="dh-h1">{page.title}</h1>
          <div className="dh-meta">
            <span>Aktualisiert am {docDate(page.updated || DOCS_UPDATED)}</span>
            <DocsCopy markdown={pageMarkdown(page, page.group.title)} url={`${SITE_URL}/docs/${page.slug}`} />
          </div>
          <p className="dh-lead">{page.intro}</p>
          {page.blocks.map((block, i) => (
            <section key={i} className="dh-block">
              {block.heading && <h2 className="dh-bh">{block.heading}</h2>}
              {block.text && <p className="dh-bt">{block.text}</p>}
              {block.list && (
                <ul className="dh-bl">
                  {block.list.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </section>
          ))}

          <div className="dh-pn">
            {prev ? (
              <Link href={`/docs/${prev.slug}`} className="dh-pn-a">
                <small>Zurück</small>
                <b>{prev.title}</b>
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link href={`/docs/${next.slug}`} className="dh-pn-a is-next">
                <small>Weiter</small>
                <b>{next.title}</b>
              </Link>
            )}
          </div>
          <DocsAsk />
        </article>
      </main>
      <DocsSearch index={index} />
      <SiteFooter />
      <SiteChat />
    </div>
  );
}
