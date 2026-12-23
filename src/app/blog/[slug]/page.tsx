import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import BlogBild from "@/components/site/BlogBild";
import StadtSeite, { stadtMeta } from "@/components/site/StadtSeite";
import { STAEDTE, stadtOf, stadtSlug } from "@/lib/staedte";
import { ARTICLES, articleOf, leseMinuten } from "@/lib/wissen";

export const generateStaticParams = () => [...ARTICLES.map((a) => ({ slug: a.slug })), ...STAEDTE.map((s) => ({ slug: stadtSlug(s) }))];
type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params;
  const stadt = stadtOf(slug);
  if (stadt) return stadtMeta(stadt);
  const a = articleOf(slug);
  return a ? { title: `${a.title} | Stundello`, description: a.text, alternates: { canonical: `/blog/${a.slug}` }, openGraph: { images: [a.img] } } : { title: "Stundello" };
}

export default async function ArticlePage({ params }: P) {
  const { slug } = await params;
  const stadt = stadtOf(slug);
  if (stadt) return <StadtSeite s={stadt} />;
  const a = articleOf(slug);
  if (!a) notFound();
  const more = ARTICLES.filter((x) => x.slug !== a.slug).slice(0, 3);
  const ld = { "@context": "https://schema.org", "@type": "Article", headline: a.title, description: a.text, datePublished: a.iso, author: { "@type": "Organization", name: "Stundello" } };
  // Inhaltsverzeichnis: jede Zwischenüberschrift bekommt einen Anker. Erst ab drei Abschnitten lohnt es sich.
  const kapitel = a.body.map((b, i) => (b.h ? { id: `abschnitt-${i}`, h: b.h } : null)).filter((x): x is { id: string; h: string } => !!x);
  const mitInhalt = kapitel.length >= 3;
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
        {/* Beitrag (Stefan, 23.12.2026): ruhige Lesespalte, Inhaltsverzeichnis daneben, Bilder klein und sauber. Stil: `bga` am Ende von site-head.css. */}
        <article className="bga">
          <header className="bga-kopf">
            <Link href="/blog" className="bga-zurueck">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden><path d="M8.5 3 4.5 7l4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
              Wissen
            </Link>
            <p className="bga-meta"><span className="bga-tag">{a.tag}</span><span>{leseMinuten(a)} Min. Lesezeit</span><time dateTime={a.iso}>{a.date}</time></p>
            <h1>{a.title}</h1>
            <p className="bga-lead">{a.text}</p>
          </header>
          <BlogBild src={a.img} gross />
          <div className={`bga-raster${mitInhalt ? "" : " ist-schmal"}`}>
            {mitInhalt && (
              <nav className="bga-inhalt" aria-label="In diesem Beitrag">
                <b>In diesem Beitrag</b>
                <ol>{kapitel.map((k) => <li key={k.id}><a href={`#${k.id}`}>{k.h}</a></li>)}</ol>
              </nav>
            )}
            <div className="bga-text">
              {a.body.map((b, i) => (
                <section key={i}>
                  {b.h && <h2 id={`abschnitt-${i}`}>{b.h}</h2>}
                  {b.p && <p>{b.p}</p>}
                  {b.list && <ul>{b.list.map((l) => <li key={l}>{l}</li>)}</ul>}
                  {b.link && <p><a href={b.link.url} target="_blank" rel="noreferrer">{b.link.label}</a></p>}
                </section>
              ))}
              <p className="bga-note">Stand {a.date}. Das ist eine Orientierung und ersetzt keine Rechtsberatung.</p>
            </div>
          </div>
          <section className="bga-los">
            <div>
              <h2>Stundello ausprobieren</h2>
              <p>Stundello bündelt Schichten, Zeiten und Team für deinen Reinigungsbetrieb in einer App.</p>
            </div>
            <Link href="/register?von=blog" className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">Kostenlos starten</Link>
          </section>
          <section className="bga-mehr">
            <h2>Weiterlesen</h2>
            <ul className="bgk">
              {more.map((m) => (
                <li key={m.slug}>
                  <Link href={`/blog/${m.slug}`}>
                    <BlogBild src={m.img} />
                    <span className="bgk-tx">
                      <p className="bgl-meta"><span className="bga-tag">{m.tag}</span><time dateTime={m.iso}>{m.date}</time></p>
                      <b>{m.title}</b>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </article>
        <SiteFooter />
      </main>
    </div>
  );
}
