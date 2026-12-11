import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import SiteChat from "@/components/SiteChat";
import { ALL_DOC_PAGES, DOC_GROUPS, docPageBySlug } from "@/lib/docs";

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
        <div className="grid gap-10 pt-14 sm:pt-20 lg:grid-cols-[240px_1fr]">
          {/* Navigation */}
          <nav aria-label="Docs" className="lg:sticky lg:top-24 lg:self-start">
            <Link href="/docs" className="text-[13.5px] font-bold text-primary">
              ← Alle Docs
            </Link>
            {DOC_GROUPS.map((group) => (
              <div key={group.id} className="mt-6">
                <p className="text-[12px] font-bold uppercase tracking-[0.06em] text-faint">
                  {group.title}
                </p>
                <ul className="mt-2 flex flex-col gap-1">
                  {group.pages.map((p) => (
                    <li key={p.slug}>
                      <Link
                        href={`/docs/${p.slug}`}
                        aria-current={p.slug === slug ? "page" : undefined}
                        className={`block rounded-xl px-3 py-1.5 text-[14.5px] font-semibold transition ${
                          p.slug === slug
                            ? "bg-primary-faint text-primary"
                            : "text-soft hover:bg-fill hover:text-ink"
                        }`}
                      >
                        {p.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>

          {/* Artikel */}
          <article className="min-w-0 max-w-3xl">
            <p className="text-[13px] font-bold text-primary">{page.group.title}</p>
            <h1 className="mt-2 text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
              {page.title}
            </h1>
            <p className="mt-4 text-[17px] leading-[1.6] text-soft">{page.intro}</p>
            {page.blocks.map((block, i) => (
              <section key={i} className="mt-9">
                {block.heading && (
                  <h2 className="text-[22px] font-bold tracking-tight">{block.heading}</h2>
                )}
                {block.text && (
                  <p className="mt-3 text-[16px] leading-[1.65] text-soft">{block.text}</p>
                )}
                {block.list && (
                  <ul className="mt-3 flex flex-col gap-2.5">
                    {block.list.map((item) => (
                      <li key={item} className="flex items-start gap-2.5 text-[16px] leading-[1.6]">
                        <span aria-hidden className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                        <span className="min-w-0">{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}

            {/* Weiter / Zurück */}
            <div className="mt-14 flex items-center justify-between gap-3">
              {prev ? (
                <Link
                  href={`/docs/${prev.slug}`}
                  className="rounded-full bg-fill px-5 py-2.5 text-[14px] font-semibold transition hover:bg-line"
                >
                  ← {prev.title}
                </Link>
              ) : (
                <span />
              )}
              {next && (
                <Link
                  href={`/docs/${next.slug}`}
                  className="rounded-full bg-primary px-5 py-2.5 text-[14px] font-semibold text-white transition hover:bg-primary/85"
                >
                  {next.title} →
                </Link>
              )}
            </div>
            <p className="mt-10 text-[13px] font-medium text-faint">
              Schifta Docs · {page.group.title}
            </p>
          </article>
        </div>
      </main>
      <SiteFooter />
      <SiteChat />
    </div>
  );
}
