import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { ALL_DOC_PAGES, DOC_GROUPS, DOCS_UPDATED, docDate, docPageBySlug, pageMarkdown, pageSearchText, readMinutes } from "@/lib/docs";
import { SITE_URL } from "@/lib/siteurl";
import BlogBild from "@/components/site/BlogBild";
import DocsAsk from "@/components/site/DocsAsk";
import DocsKarten from "@/components/site/DocsKarten";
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
 * Hilfe-Artikel im Aufbau der Blog-Beiträge (Stefan, 26.12.2026: „exakt so wie die Blogs"): Kopf, großes Bild,
 * links Inhalt und alle Artikel, rechts der Text mit Kurzfassung und Fragen, unten Weiterlesen. Gleiche Klassen (`bga`).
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
  const nah = page.group.pages.filter((p) => p.slug !== slug);
  const mehr = [...nah.map((p) => docPageBySlug(p.slug)!), ...ALL_DOC_PAGES.slice(idx + 1), ...ALL_DOC_PAGES].filter((p, i, l) => p.slug !== slug && l.findIndex((x) => x.slug === p.slug) === i).slice(0, 3);

  const index = ALL_DOC_PAGES.map((x) => ({ slug: x.slug, title: x.title, group: x.group.title, intro: x.intro, text: pageSearchText(x) }));
  const groups = DOC_GROUPS.map((g) => ({ id: g.id, title: g.title, pages: g.pages.map((x) => ({ slug: x.slug, title: x.title })) }));
  const kapitel = page.blocks.map((b, i) => (b.heading ? { id: `abschnitt-${i}`, h: b.heading } : null)).filter((x): x is { id: string; h: string } => !!x);
  if (page.fragen?.length) kapitel.push({ id: "fragen", h: "Häufige Fragen" });

  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10 dn-artikel">
        <article className="bga">
          <header className="bga-kopf">
            <nav aria-label="Brotkrumen" className="dh-crumb">
              <Link prefetch={false} href="/docs">Hilfe</Link>
              <span aria-hidden>›</span>
              <Link prefetch={false} href={`/docs/kollektion/${page.group.id}`}>{page.group.title}</Link>
            </nav>
            <h1>{page.title}</h1>
            <p className="bga-lead">{page.intro}</p>
            <div className="dn-art-meta">
              <p className="bga-meta bga-meta-z"><span>Aktualisiert am {docDate(page.updated || DOCS_UPDATED)}</span><i aria-hidden>·</i><span>{readMinutes(page)} Min. Lesezeit</span></p>
              <DocsCopy markdown={pageMarkdown(page, page.group.title)} url={`${SITE_URL}/docs/${page.slug}`} />
            </div>
          </header>
          {page.bild && (
            <figure className="dn-figur">
              <BlogBild src={page.bild} gross />
              {page.bildText && <figcaption>{page.bildText}</figcaption>}
            </figure>
          )}
          <div className="bga-raster">
            <div className="bga-inhalt dn-inhalt">
              <nav aria-label="Auf dieser Seite">
                <b>Auf dieser Seite</b>
                <ol>{kapitel.map((k) => <li key={k.id}><a href={`#${k.id}`}>{k.h}</a></li>)}</ol>
              </nav>
              <DocsSide groups={groups} active={slug} />
            </div>
            <div className="bga-text">
              {page.kurz && (
                <aside className="dn-kurz">
                  <b>Kurz gesagt</b>
                  <ul>
                    {page.kurz.map((k) => (
                      <li key={k}><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4.500 10.500l3.700 3.700 7.300-8.200" /></svg>{k}</li>
                    ))}
                  </ul>
                </aside>
              )}
              {page.blocks.map((block, i) => {
                const schritte = !!block.list && /^so |reihenfolge|schließt du/i.test(block.heading || "");
                return (
                  <section key={i}>
                    {block.heading && <h2 id={`abschnitt-${i}`}>{block.heading}</h2>}
                    {block.text && <p>{block.text}</p>}
                    {block.list && (schritte
                      ? <ol className="dn-schritte">{block.list.map((l, n) => <li key={l}><i aria-hidden>{n + 1}</i><span>{l}</span></li>)}</ol>
                      : <ul>{block.list.map((l) => <li key={l}>{l}</li>)}</ul>)}
                  </section>
                );
              })}
              {!!page.fragen?.length && (
                <section>
                  <h2 id="fragen">Häufige Fragen</h2>
                  <div className="dn-fragen">
                    {page.fragen.map((f) => (
                      <details key={f.q}>
                        <summary>{f.q}<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.400" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg></summary>
                        <p>{f.a}</p>
                      </details>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>
          <section className="bga-mehr">
            <h2>Weiterlesen</h2>
            <DocsKarten seiten={mehr} />
          </section>
          <DocsAsk />
        </article>
        <SiteFooter />
      </main>
      <DocsSearch index={index} />
      <SiteChat />
    </div>
  );
}
