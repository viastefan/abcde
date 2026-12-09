import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

/**
 * PWA-Manifest — Name kommt aus der zentralen Marken-Stelle.
 * Icons als SVG (Textdateien, über den Snapshot-Push übertragbar);
 * PNG-Icons für ältere iOS-Versionen können später per Git-Push ergänzt werden.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${BRAND.name} — ${BRAND.tagline}`,
    short_name: BRAND.name,
    description: BRAND.description,
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    lang: "de",
    icons: [
      { src: "/icons/icon-any.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icons/icon-maskable.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
