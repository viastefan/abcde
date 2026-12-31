import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BRAND } from "@/lib/brand";
import { ALL_DOC_PAGES, DOC_GROUPS, pageSearchText, readMinutes } from "@/lib/docs";
import DocsSearch from "@/components/site/DocsSearch";
import { Kopf, Seite, Teil } from "@/components/neu/Seite";
import { Beitraege, Zeile } from "@/components/neu/Lesen";
import { Hilfe } from "@/components/neu/NeuDocs";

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

/** Eine Kollektion der Hilfe im neuen Stil (31.12.2026): ihre Artikel als Karten, darunter die Support-Anfrage. ⌘K öffnet die Suche. */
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
    <Seite schluss={false}>
      <Kopf h1={group.title} satz={group.blurb} mehr={<Zeile><Link prefetch={false} href="/docs">Hilfe</Link><span>{group.pages.length === 1 ? "1 Artikel" : `${group.pages.length} Artikel`}</span></Zeile>} />
      <Teil h="Artikel" grau><Beitraege liste={ALL_DOC_PAGES.filter((p) => p.group.id === group.id).map((p) => ({ href: `/docs/${p.slug}`, h: p.title, p: p.intro, bild: p.bild, unter: `${readMinutes(p)} Min. Lesezeit` }))} /></Teil>
      <Hilfe />
      <div className="site-scope" style={{ display: "contents" }}><DocsSearch index={index} /></div>
    </Seite>
  );
}
