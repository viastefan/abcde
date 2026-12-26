import { SITE_URL } from "@/lib/siteurl";
import type { MetadataRoute } from "next";

/** Website offen für Suchmaschinen, App-, Auth- und API-Bereiche nicht. */
export default function robots(): MetadataRoute.Robots {
  const base = SITE_URL;
  return {
    rules: [
      {
        userAgent: "*",
        // Die Konnektor-Adresse darf abgerufen werden: Fügt jemand sie in einen KI-Chat ein, landet der Dienst
        // bei der Anleitung statt bei „Zugriff blockiert“. Sie gibt ohne Anmeldung keine Daten heraus.
        allow: ["/", "/api/mcp"],
        disallow: ["/app", "/app/", "/api/", "/login", "/register"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
