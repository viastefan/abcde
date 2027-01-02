import { BRAND } from "@/lib/brand";
import { krumen } from "@/lib/ld";
import { SITE_URL } from "@/lib/siteurl";

/** Strukturierte Daten für einfache Unterseiten (Audit, 22.12.2026): WebPage, eingehängt in Website und App. Dazu die Brotkrumen Start › Seite (02.01.2027). */
export default function SeitenLd({ pfad, name, typ = "WebPage" }: { pfad: string; name: string; typ?: string }) {
  const ld = { "@context": "https://schema.org", "@type": typ, "@id": `${SITE_URL}${pfad}`, url: `${SITE_URL}${pfad}`, name: `${name} — ${BRAND.name}`, inLanguage: "de", isPartOf: { "@id": `${SITE_URL}/#website` }, about: { "@id": `${SITE_URL}/#app` } };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([ld, krumen(pfad, name)]) }} />;
}
