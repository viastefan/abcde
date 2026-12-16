import { SITE_URL } from "@/lib/siteurl";
import type { MetadataRoute } from "next";

/** Website offen für Suchmaschinen, App-, Auth- und API-Bereiche nicht. */
export default function robots(): MetadataRoute.Robots {
  const base = SITE_URL;
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/app", "/app/", "/api/", "/login", "/register"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
