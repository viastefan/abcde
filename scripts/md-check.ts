/** Prüft lib/ai/md.ts: npx tsx scripts/md-check.ts */
import { blocks, plainText } from "../src/lib/ai/md";
const ok = (name: string, a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) { console.error("FEHLER", name, JSON.stringify(a)); process.exitCode = 1; } };
const kinds = (s: string) => blocks(s).map((b) => b.kind).join(" ");
ok("Absatz und Liste", kinds("Es fehlt **Lena**:\n- eins\n- zwei\n\nFertig."), "p li li p");
ok("Text", plainText("Es fehlt **Lena**:\n- eins\n1. zwei"), "Es fehlt Lena:\n• eins\n1. zwei");
ok("Überschrift", plainText("## Plan\nText"), "Plan\nText");
ok("Tabelle", plainText("| Wer | Zeit |\n|---|---|\n| Anna | 8–12 |"), "Wer, Zeit\nAnna, 8–12");
ok("Rechnen bleibt", plainText("3 * 4 * 5 = 60 und 8_12_x"), "3 * 4 * 5 = 60 und 8_12_x");
ok("Datum ist keine Liste", kinds("28. Dezember ist frei"), "p");
ok("Zeilen im Absatz", plainText("a\nb"), "a\nb");
ok("Verweis", plainText("[DGUV](https://www.dguv.de)"), "DGUV");
ok("Trennlinie weg", kinds("a\n---\nb"), "p p");
ok("halber Stern", plainText("** offen"), "** offen");
console.log("fertig");
