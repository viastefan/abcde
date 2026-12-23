import BlogFilter from "@/components/site/BlogFilter";
import { ARTICLES, leseMinuten } from "@/lib/wissen";

/**
 * Wissen als Übersicht. Die Beiträge stehen in src/lib/wissen.ts (neue oben in ARTICLES); hier geht nur das Nötige
 * für die Karten an den Browser, nicht der ganze Text. Darstellung: BlogFilter.
 */
export default function BlogListe() {
  const liste = [...ARTICLES].sort((a, b) => b.iso.localeCompare(a.iso)).map((a) => ({ slug: a.slug, title: a.title, text: a.text, img: a.img, tag: a.tag, date: a.date, iso: a.iso, min: leseMinuten(a) }));
  return <BlogFilter liste={liste} />;
}
