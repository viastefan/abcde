import type { MetadataRoute } from "next";

/** Nur die öffentliche Website — App-, Login- und Register-Routen gehören nicht in die Sitemap. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = (
    process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
  ).replace(/\/$/, "");
  const now = new Date();
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/funktionen`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/reinigung`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${base}/vergleich`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
  ];
}
