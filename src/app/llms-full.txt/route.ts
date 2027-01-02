import { TEXTE } from "@/app/faq/texte";
import { ANTWORTEN, KURZ, LANG, NICHT, SEITEN, STAND_WORT, STECKBRIEF } from "@/lib/fakten";
import { SITE_URL } from "@/lib/siteurl";
import { TARIFE } from "@/lib/tarif";
import { ARTICLES } from "@/lib/wissen";

/** /llms-full.txt: alles Wichtige als ein Text für KI-Suchen: Steckbrief, Tarife, alle Fragen der Seite /faq, Wissen-Artikel (Stefan, 02.01.2027). */
export const dynamic = "force-static";

export function GET() {
  const t = [
    "# Stundello: alle Fakten",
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
    ...ANTWORTEN.flatMap(([f, a]) => [`### ${f}`, "", a, ""]),
    "## Tarife",
    "",
    ...(["free", "team", "ultra"] as const).flatMap((id) => [`### ${TARIFE[id].name}`, "", ...TARIFE[id].features.map((f) => `- ${f.replace(/ — /g, ": ")}`), ""]),
    "## Was Stundello nicht ist",
    "",
    ...NICHT.map(([h, p]) => `- ${h}: ${p}`),
    "",
    "## Fragen und Antworten",
    "",
    ...TEXTE.de.gruppen.flatMap(([thema, fragen]) => [`### ${thema}`, "", ...fragen.flatMap(([f, a]) => [`**${f}**`, "", a, ""])]),
    "## Seiten",
    "",
    ...SEITEN.map(([p, n, i]) => `- [${n}](${SITE_URL}${p}): ${i}`),
    "",
    "## Wissen",
    "",
    ...ARTICLES.map((a) => `- [${a.title}](${SITE_URL}/blog/${a.slug})`),
    "",
  ].join("\n");
  return new Response(t, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
