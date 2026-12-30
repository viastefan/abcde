/**
 * Freie Zusätze in einen Vertragstext einbauen, nach festen Regeln
 * (Stefan, 30.12.2026). Vertrags- und Lohninhalte gehen nie an ein
 * Sprachmodell: alles hier ist reines Textersetzen auf unserem Server.
 *
 * Erkannt werden Urlaubstage, Stundenlohn, Stunden je Woche und Beginn.
 * Alles andere kommt wörtlich als neuer Absatz „Zusatz" dazu.
 */
import { dateWord, withoutSignBlock } from "./contract-words";

const RULES: { wish: RegExp; spot: RegExp }[] = [
  { wish: /(\d{1,2})\s*(?:Tage[n]?\s+Urlaub|Urlaubstage)|Urlaub(?:stage)?\D{0,12}?(\d{1,2})\s*Tage/i, spot: /(Anspruch auf )(\S+?)( Arbeitstage)/ },
  { wish: /(?:Stundenlohn|Lohn)\D{0,20}?(\d{1,3}(?:,\d{1,2})?)(?![\d.])/i, spot: /(Stundenlohn von )(\S+?)( Euro)/ },
  { wish: /(\d{1,2}(?:,\d)?)\s*(?:Stunden|Std\.?)\s*(?:je|pro|die|in der)\s*Woche/i, spot: /((?:Arbeitszeit beträgt ))(\S+?)( Stunden)/ },
  { wish: /(?:Beginn|beginnt|Start)\D{0,12}?(\d{1,2}\.\d{1,2}\.\d{4})/i, spot: /(beginnt am )(\S+?(?: \S+ \d{4})?)( und |\.)/ },
];

export function addToContract(text: string, wish: string): string {
  const clean = wish.trim().replace(/\s+/g, " ");
  if (!clean) return text;
  // Ein einzelner, kurzer Wunsch zu einem bekannten Punkt ändert die Zahl an Ort und Stelle.
  if (clean.length <= 60 && !/\bund\b|[;\n]/i.test(clean)) {
    for (const r of RULES) {
      const m = r.wish.exec(clean);
      const value = m?.[1] || m?.[2];
      if (value && r.spot.test(text)) return text.replace(r.spot, (_, a: string, _old: string, b: string) => `${a}${value.includes(".") ? dateWord(value) : value}${b}`);
    }
  }
  const body = withoutSignBlock(text);
  const tail = text.slice(body.length);
  const numbers = [...body.matchAll(/^§\s*(\d+)/gm)].map((m) => Number(m[1]));
  const head = numbers.length ? `§ ${Math.max(...numbers) + 1} Zusatz` : "Zusatz";
  const sentence = clean.charAt(0).toUpperCase() + clean.slice(1) + (/[.!?]$/.test(clean) ? "" : ".");
  return `${body.trimEnd()}${body.trim() ? "\n\n" : ""}${head}\n${sentence}${tail}`;
}
