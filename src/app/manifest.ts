import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

/**
 * PWA-Manifest — Name aus der zentralen Marken-Stelle, Icons:
 * Iris WEISS auf Hellblau #f1ece3 (Stefan, 13.12.2026) —
 * 192/512 „any" + 512 „maskable" (Safe-Zone). Start ist die
 * App-Ansicht; der Splash läuft über background_color + WelcomeSplash.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/app",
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
      { src: "/icons/icon-192.png?v=52", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png?v=52", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png?v=52", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
