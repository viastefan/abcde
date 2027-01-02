import { SITE_URL } from "@/lib/siteurl";
import type { MetadataRoute } from "next";

/**
 * Öffentlich ist nur die Website. Die App unter /app/*, die API sowie Login/Register bleiben draußen
 * (Audit 21.12.2026: vorher war nur /api/ gesperrt). Die Konnektor-Adresse /api/mcp darf abgerufen werden: Fügt jemand sie in einen
 * KI-Chat ein, landet der Dienst bei der Anleitung statt bei „Zugriff blockiert“. Sie gibt ohne Anmeldung keine Daten heraus.
 * KI-Suchen sind ausdrücklich willkommen (Stefan, 02.01.2027, Ausbau für GEO): dieselben Regeln, aber beim Namen genannt,
 * damit kein Anbieter rätseln muss. Für sie gibt es /llms.txt und /llms-full.txt.
 */
const ERLAUBT = ["/", "/api/mcp", "/llms.txt", "/llms-full.txt"];
const GESPERRT = ["/app", "/app/", "/api/", "/login", "/register"];
const KI = ["GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "Bingbot", "Amazonbot", "MistralAI-User", "DuckAssistBot", "meta-externalagent", "CCBot"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: ERLAUBT, disallow: GESPERRT },
      { userAgent: KI, allow: ERLAUBT, disallow: GESPERRT },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
