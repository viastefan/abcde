import type { MetadataRoute } from "next";

/** Nur die öffentliche Website — App-, Login- und Register-Routen gehören nicht in die Sitemap. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = (
    process.env.NEXT_PUBLIC_APP_URL || "https://abcde-festag.vercel.app"
  ).replace(/\/$/, "");
  return [{ url: `${base}/`, changeFrequency: "weekly", priority: 1 }];
}
