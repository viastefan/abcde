import { SITE_URL } from "@/lib/siteurl";
import { MARKT_WEBSITE } from "@/lib/market-switch";
import { STAEDTE, stadtSlug } from "@/lib/staedte";
import { ARTICLES } from "@/lib/wissen";
import type { MetadataRoute } from "next";

/** Nur die öffentliche Website — App-, Login- und Register-Routen gehören nicht in die Sitemap. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = SITE_URL;
  const now = new Date();
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/funktionen`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    ...(MARKT_WEBSITE ? [{ url: `${base}/marktplatz`, lastModified: now, changeFrequency: "weekly" as const, priority: 0.9 }] : []),
    { url: `${base}/ablauf`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/berufe`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/ki`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/reinigung`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/gebaeudereinigung`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/wechsel`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/preise`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/garantie`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/daten`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/sicherheit`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/faq`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/fakten`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/kontakt`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/unternehmen`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/impressum`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/download`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/konto-loeschen`, lastModified: now, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/blog`, lastModified: now, changeFrequency: "weekly" as const, priority: 0.7 },
    { url: `${base}/feiertage`, lastModified: now, changeFrequency: "yearly" as const, priority: 0.7 },
    ...ARTICLES.map((a) => ({ url: `${base}/blog/${a.slug}`, lastModified: new Date(a.iso), changeFrequency: "monthly" as const, priority: 0.7 })),
    ...STAEDTE.map((s) => ({ url: `${base}/blog/${stadtSlug(s)}`, lastModified: new Date("2026-12-16"), changeFrequency: "monthly" as const, priority: 0.6 })),
    { url: `${base}/stundenzettel`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/vergleich`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/konnektoren`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/docs`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
    { url: `${base}/datenschutz`, lastModified: now, changeFrequency: "yearly", priority: 0.3 },
  ];
}
