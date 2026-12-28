/** Eigenes Manifest: „Anfragen" liegt als eigenes Zeichen auf dem Home-Bildschirm. iPhones erlauben Push nur dort. */
export const dynamic = "force-static";
export function GET() {
  return new Response(JSON.stringify({
    id: "/anfragen", name: "Stundello Anfragen", short_name: "Anfragen", start_url: "/anfragen", scope: "/", display: "standalone",
    background_color: "#ffffff", theme_color: "#ffffff", lang: "de",
    icons: [
      { src: "/icons/icon-192.png?v=101", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png?v=101", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  }), { headers: { "Content-Type": "application/manifest+json; charset=utf-8" } });
}
