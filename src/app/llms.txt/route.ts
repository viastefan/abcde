import { ANTWORTEN, KURZ, LANG, NICHT, SEITEN, STAND_WORT, STECKBRIEF } from "@/lib/fakten";
import { SITE_URL } from "@/lib/siteurl";

/** /llms.txt: die Kurzfassung für KI-Suchen, gebaut aus lib/fakten.ts (Stefan, 02.01.2027). Die lange Fassung steht unter /llms-full.txt. */
export const dynamic = "force-static";

export function GET() {
  const t = [
    "# Stundello",
    "",
    `> ${KURZ} ${LANG}`,
    "",
    `Stand: ${STAND_WORT}. Quelle aller Angaben ist ${SITE_URL}. Preise sind netto in Euro.`,
    "",
    "## Steckbrief",
    "",
    ...STECKBRIEF.map(([a, b]) => `- ${a}: ${b}`),
    "",
    "## Kurze Antworten",
    "",
    ...ANTWORTEN.slice(1).flatMap(([f, a]) => [`### ${f}`, "", a, ""]),
    "## Was Stundello nicht ist",
    "",
    ...NICHT.map(([h, p]) => `- ${h}: ${p}`),
    "",
    "## Seiten",
    "",
    ...SEITEN.map(([p, n, i]) => `- [${n}](${SITE_URL}${p}): ${i}`),
    "",
    "## Mehr",
    "",
    `- [Alle Fragen und Antworten als Text](${SITE_URL}/llms-full.txt)`,
    `- [Sitemap](${SITE_URL}/sitemap.xml)`,
    "",
  ].join("\n");
  return new Response(t, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
