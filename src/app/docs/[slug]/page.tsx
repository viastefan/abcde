import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { ALL_DOC_PAGES, DOC_GROUPS, docPageBySlug, readMinutes } from "@/lib/docs";
import DocsAsk from "@/components/site/DocsAsk";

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

  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-5 pb-24 sm:px-8">
        <div className="docs-main grid gap-10 lg:grid-cols-[240px_1fr] lg:gap-14">
          {/* Navigation: Gruppen und Seiten, aktive Seite markiert. */}
          <nav aria-label="Docs" className="docs-side lg:sticky lg:top-24 lg:self-start">
            {DOC_GROUPS.map((group) => (
              <div key={group.id} className="docs-side-g">
                <p className="docs-side-h">{group.title}</p>
                <ul>
                  {group.pages.map((p) => (
                    <li key={p.slug}>
                      <Link href={`/docs/${p.slug}`} aria-current={p.slug === slug ? "page" : undefined} className={`docs-side-a ${p.slug === slug ? "is-on" : ""}`}>
                        {p.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>

          {/* Artikel */}
          <article className="docs-art min-w-0 max-w-3xl">
            <nav aria-label="Brotkrümel" className="docs-crumb !pt-0">
              <Link href="/">Start</Link>
              <span aria-hidden>/</span>
              <Link href="/docs">Docs</Link>
              <span aria-hidden>/</span>
              <Link href={`/docs#${page.group.id}`}>{page.group.title}</Link>
            </nav>
            <h1 className="docs-a-h1">{page.title}</h1>
            <p className="docs-meta mt-3">
              {page.group.title} · {readMinutes(page)} Min. Lesezeit
            </p>
            <p className="docs-lead">{page.intro}</p>
            {page.blocks.map((block, i) => (
              <section key={i} className="docs-block">
                {block.heading && <h2 className="docs-bh">{block.heading}</h2>}
                {block.text && <p className="docs-bt">{block.text}</p>}
                {block.list && (
                  <ul className="docs-bl">
                    {block.list.map((item) => (
                      <li key={item}>
                        <span aria-hidden className="docs-tick">
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M4 12.5l5 5L20 6.5" />
                          </svg>
                        </span>
                        <span className="min-w-0">{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}

            {/* Weiter / Zurück als Karten. */}
            <div className="docs-pn">
              {prev ? (
                <Link href={`/docs/${prev.slug}`} className="docs-pn-a">
                  <span className="docs-meta">← Zurück</span>
                  <span className="docs-pn-t">{prev.title}</span>
                </Link>
              ) : (
                <span />
              )}
              {next && (
                <Link href={`/docs/${next.slug}`} className="docs-pn-a is-next">
                  <span className="docs-meta">Weiter →</span>
                  <span className="docs-pn-t">{next.title}</span>
                </Link>
              )}
            </div>
            <DocsAsk />
          </article>
        </div>
      </main>
      <SiteFooter />
      <SiteChat />
    </div>
  );
}
