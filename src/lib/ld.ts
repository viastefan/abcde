import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";

/** Brotkrumen als strukturierte Angabe: Start › Seite (Stefan, 02.01.2027, Ausbau für KI-Suchen). */
export const krumen = (pfad: string, name: string) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [
    { "@type": "ListItem", position: 1, name: BRAND.name, item: `${SITE_URL}/` },
    { "@type": "ListItem", position: 2, name, item: `${SITE_URL}${pfad}` },
  ],
});
