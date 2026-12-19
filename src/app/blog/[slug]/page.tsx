import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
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
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
        <article className="bl">
          <p className="bl-meta"><Link href="/blog">Wissen</Link> {a.tag} · {leseMinuten(a)} Min. · {a.date}</p>
          <h1>{a.title} <span>{a.text}</span></h1>
          <Image src={a.img} alt="" width={1400} height={760} priority className="bl-img" />
          <div className="bl-body">
            {a.body.map((b, i) => (
              <section key={i}>
                {b.h && <h2>{b.h}</h2>}
                {b.p && <p>{b.p}</p>}
                {b.list && <ul>{b.list.map((l) => <li key={l}>{l}</li>)}</ul>}
                {b.link && <p><a href={b.link.url} target="_blank" rel="noreferrer">{b.link.label}</a></p>}
              </section>
            ))}
            <p className="bl-note">Stand {a.date}. Das ist eine Orientierung und ersetzt keine Rechtsberatung.</p>
          </div>
          <h2 className="bl-more">Weiterlesen</h2>
          <ul className="bl-cards">
            {more.map((m) => (
              <li key={m.slug}><Link href={`/blog/${m.slug}`}><Image src={m.img} alt="" width={640} height={400} /><b>{m.title}</b><span>{m.tag}</span></Link></li>
            ))}
          </ul>
        </article>
        <SiteFooter />
      </main>
    </div>
  );
}
