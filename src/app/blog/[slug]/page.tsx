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
  // Teilen (Stefan, 25.12.2026, Vorbild Superchat): vier ruhige Knöpfe, nur Links, kein Skript eines Netzwerks.
  const adresse = encodeURIComponent(`https://www.stundello.de/blog/${a.slug}`);
  const titel = encodeURIComponent(a.title);
  const teilen = (
    <div className="bga-teilen" aria-label="Beitrag teilen">
      <a href={`https://wa.me/?text=${titel}%20${adresse}`} target="_blank" rel="noopener noreferrer" aria-label="Über WhatsApp teilen"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" /><path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" /></svg></a>
      <a href={`https://www.linkedin.com/sharing/share-offsite/?url=${adresse}`} target="_blank" rel="noopener noreferrer" aria-label="Auf LinkedIn teilen"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8 11v5M8 8v.01M12 16v-5M16 16v-3a2 2 0 0 0-4 0" /></svg></a>
      <a href={`https://www.facebook.com/sharer/sharer.php?u=${adresse}`} target="_blank" rel="noopener noreferrer" aria-label="Auf Facebook teilen"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M7 10v4h3v7h4v-7h3l1-4h-4V8a1 1 0 0 1 1-1h3V3h-3a5 5 0 0 0-5 5v2H7" /></svg></a>
      <a href={`https://twitter.com/intent/tweet?url=${adresse}&text=${titel}`} target="_blank" rel="noopener noreferrer" aria-label="Auf X teilen"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 4l11.7 16H20L8.3 4zM4 20l6.8-6.8M13.2 10.8 20 4" /></svg></a>
    </div>
  );
  // Kasten mitten im Text (wie bei Superchat): nach dem zweiten Abschnitt, wenn der Beitrag lang genug ist.
  const kastenNach = a.body.length >= 4 ? 1 : -1;
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
        {/* Beitrag (Stefan, 23.12.2026): ruhige Lesespalte, Inhaltsverzeichnis daneben, Bilder klein und sauber. Stil: `bga` am Ende von site-head.css. */}
        <article className="bga">
          <header className="bga-kopf">
            <Link prefetch={false} href="/blog" className="bga-zurueck">
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden><path d="M8.5 3 4.5 7l4 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
              Wissen
            </Link>
            <p className="bga-meta"><span className="bga-tag">{a.tag}</span></p>
            <p className="bga-meta bga-meta-z"><time dateTime={a.iso}>{a.date}</time><i aria-hidden>·</i><span>{leseMinuten(a)} Min. Lesezeit</span></p>
            <h1>{a.title}</h1>
            <p className="bga-lead">{a.text}</p>
          </header>
          <BlogBild src={a.img} gross />
          <div className={`bga-raster${mitInhalt ? "" : " ist-schmal"}`}>
            {mitInhalt && (
              <nav className="bga-inhalt" aria-label="In diesem Beitrag">
                <b>In diesem Beitrag</b>
                <ol>{kapitel.map((k) => <li key={k.id}><a href={`#${k.id}`}>{k.h}</a></li>)}</ol>
                {teilen}
              </nav>
            )}
            <div className="bga-text">
              {a.body.map((b, i) => (
                <section key={i}>
                  {b.h && <h2 id={`abschnitt-${i}`}>{b.h}</h2>}
                  {b.p && <p>{b.p}</p>}
                  {b.list && <ul>{b.list.map((l) => <li key={l}>{l}</li>)}</ul>}
                  {b.link && <p><a href={b.link.url} target="_blank" rel="noreferrer">{b.link.label}</a></p>}
                  {i === kastenNach && (
                    <aside className="bga-kasten">
                      <div className="bga-kasten-tx">
                        <p className="bga-kasten-l">Kostenlos starten</p>
                        <h3>Schichten, Zeiten und Team in einer App</h3>
                        <p>Stundello hält Beginn, Ende und Pausen am Objekt fest und bereitet den Stundenzettel vor.</p>
                        <Link prefetch={false} href="/register?von=blog-kasten" className="site-btn inline-flex h-11 items-center px-5 text-[15px] font-semibold">Jetzt ausprobieren</Link>
                      </div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <div className="bga-kasten-b" aria-hidden><img src="/media/handy/heute.webp?v=11" alt="" loading="lazy" /></div>
                    </aside>
                  )}
                </section>
              ))}
              <aside className="bga-hinweis">
                <p className="bga-kasten-l">Hinweis</p>
                <p>Stand {a.date}. Das ist eine Orientierung und ersetzt keine Rechtsberatung.</p>
              </aside>
              {!mitInhalt && teilen}
            </div>
          </div>
          <section className="bga-los">
            <div>
              <h2>Stundello ausprobieren</h2>
              <p>Stundello bündelt Schichten, Zeiten und Team für deinen Reinigungsbetrieb in einer App.</p>
            </div>
            <Link prefetch={false} href="/register?von=blog" className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">Kostenlos starten</Link>
          </section>
          <section className="bga-mehr">
            <h2>Weiterlesen</h2>
            <ul className="bgk">
              {more.map((m) => (
                <li key={m.slug}>
                  <Link prefetch={false} href={`/blog/${m.slug}`}>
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
