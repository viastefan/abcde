import { MARKT_WEBSITE } from "@/lib/market-switch";
import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { DOC_GROUPS, pageSearchText } from "@/lib/docs";
import { Seite } from "@/components/neu/Seite";
import NeuDocs from "@/components/neu/NeuDocs";
import SeitenLd from "@/components/site/SeitenLd";

export const metadata: Metadata = {
  title: `Docs — ${BRAND.name}`,
  description:
    `Die Stundello-Dokumentation: Erste Schritte, Nello, Umzug, Planung, ${MARKT_WEBSITE ? "Marktplatz, " : ""}Betrieb und Hilfe bei Problemen, kurz und ehrlich erklärt.`,
  alternates: { canonical: "/docs" },
};

/** Hilfe-Start (Stefan, 31.12.2026): Suche, Kollektionen mit ihren Artikeln, oft Gelesenes, Anfrage an den Support. */
export default function DocsPage() {
  return (
    <Seite schluss={false}>
      <SeitenLd pfad="/docs" name="Docs & Hilfe" />
      <NeuDocs gruppen={DOC_GROUPS.map((g) => ({ id: g.id, titel: g.title, satz: g.blurb, seiten: g.pages.map((p) => ({ slug: p.slug, titel: p.title, satz: p.intro, text: pageSearchText(p) })) }))} />
    </Seite>
  );
}
