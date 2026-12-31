import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { ALL_DOC_PAGES, DOC_GROUPS, DOCS_UPDATED, docDate, docPageBySlug, pageMarkdown, pageSearchText, readMinutes } from "@/lib/docs";
import { SITE_URL } from "@/lib/siteurl";
import DocsSearch, { DocsSearchButton } from "@/components/site/DocsSearch";
import DocsCopy from "@/components/site/DocsCopy";
import { Kopf, Seite, Teil, seite as n } from "@/components/neu/Seite";
import { Beitraege, Bild, Lesen, lesen as s, Zeile } from "@/components/neu/Lesen";
import { Hilfe } from "@/components/neu/NeuDocs";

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

/** Hilfe-Artikel im neuen Stil (31.12.2026), gebaut wie die Beiträge unter Wissen: Bild, Verzeichnis mit allen Artikeln, Kurzfassung, Schritte, Fragen, Support-Anfrage. */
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
  const kapitel = page.blocks.map((b, i) => (b.heading ? { id: `abschnitt-${i}`, h: b.heading } : null)).filter((x): x is { id: string; h: string } => !!x);
  if (page.fragen?.length) kapitel.push({ id: "fragen", h: "Häufige Fragen" });

  return (
    <Seite schluss={false}>
      <Kopf h1={page.title} satz={page.intro} mehr={<Zeile><Link prefetch={false} href="/docs">Hilfe</Link><Link prefetch={false} href={`/docs/kollektion/${page.group.id}`}>{page.group.title}</Link><span>{docDate(page.updated || DOCS_UPDATED)}</span><span>{readMinutes(page)} Min. Lesezeit</span></Zeile>}>
        {page.bild && <><Bild src={page.bild} name={page.slug} gross />{page.bildText && <p className={s.unterbild}>{page.bildText}</p>}</>}
      </Kopf>
      <section className={n.text}>
        <Lesen kapitel={kapitel} neben={<><DocsSearchButton className={s.suchen} /><nav className={s.alle} aria-label="Alle Artikel">{DOC_GROUPS.map((g) => <details key={g.id} open={g.id === page.group.id}><summary>{g.title}</summary>{g.pages.map((x) => <Link key={x.slug} prefetch={false} href={`/docs/${x.slug}`} aria-current={x.slug === slug ? "page" : undefined}>{x.title}</Link>)}</details>)}</nav></>}>
          {page.kurz && <section className={s.kurz}><b>Kurz gesagt</b><ul>{page.kurz.map((k) => <li key={k}><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4.5 10.5l3.7 3.7 7.3-8.2" /></svg>{k}</li>)}</ul></section>}
          {page.blocks.map((b, i) => {
            const schritte = !!b.list && /^so (geht|läuft)|reihenfolge|schließt du/i.test(b.heading || "");
            return (
              <section key={i} id={b.heading ? `abschnitt-${i}` : undefined}>
                {b.heading && <h2>{b.heading}</h2>}
                {b.text && <p>{b.text}</p>}
                {b.list && (schritte ? <ol className={s.schritte}>{b.list.map((l) => <li key={l}>{l}</li>)}</ol> : <ul>{b.list.map((l) => <li key={l}>{l}</li>)}</ul>)}
              </section>
            );
          })}
          {!!page.fragen?.length && <section id="fragen"><h2>Häufige Fragen</h2><div className={n.fragen}>{page.fragen.map((f) => <details key={f.q}><summary>{f.q}<i aria-hidden /></summary><div><p>{f.a}</p></div></details>)}</div></section>}
          <div className={s.kopie}><DocsCopy markdown={pageMarkdown(page, page.group.title)} url={`${SITE_URL}/docs/${page.slug}`} /></div>
        </Lesen>
      </section>
      <Teil h="Weiterlesen" grau><Beitraege liste={mehr.map((p) => ({ href: `/docs/${p.slug}`, h: p.title, p: p.intro, bild: p.bild }))} /></Teil>
      <Hilfe />
      <div className="site-scope" style={{ display: "contents" }}><DocsSearch index={index} /></div>
    </Seite>
  );
}
