/* Verträge mit Nello umschreiben, ohne dass Lohn oder Personen das Haus verlassen (Stefan, 30.12.2026, 11:24:
   „wie es am besten ist"). Bevor ein Text an das Sprachmodell geht, werden Geldbeträge, Kontonummern, E-Mail-Adressen,
   Telefonnummern, Geburtsdaten und bekannte Namen durch Marken wie ⟦B1⟧ ersetzt. Das Modell sieht nur die Marken und
   lässt sie stehen; danach kommen die echten Werte zurück. Dieselbe Karte gilt für Text und Anweisung, damit
   „Stundenlohn auf 15,50 €" als „Stundenlohn auf ⟦B2⟧" ankommt und richtig zurückkehrt. */

export type Mask = { put: (s: string) => string; back: (s: string) => string; count: number; intact: (s: string) => boolean };

const RULES: [string, RegExp][] = [
  ["K", /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){3,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g], // IBAN
  ["M", /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g], // E-Mail
  ["B", /(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?\s?(?:€|EUR\b|Euro\b)|(?:€|EUR)\s?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?/g], // Geld
  ["G", /\b(?:geb(?:oren)?\.?\s*(?:am\s*)?)\d{1,2}\.\s?\d{1,2}\.\s?\d{2,4}/gi], // Geburtsdatum
  ["T", /(?:\+\d{2}|\b0)\d{2,4}[\s/-]?\d{3,}[\s-]?\d{2,}\b/g], // Telefon
];

export function makeMask(names: string[] = []): Mask {
  const real: string[] = [];
  const seen = new Map<string, string>();
  const tag = (kind: string, value: string) => {
    const hit = seen.get(value);
    if (hit) return hit;
    real.push(value);
    const t = `⟦${kind}${real.length}⟧`;
    seen.set(value, t);
    return t;
  };
  const known = [...new Set(names.map((n) => n.trim()).filter((n) => n.length >= 3))].sort((a, b) => b.length - a.length);
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const put = (s: string) => {
    let out = s;
    for (const n of known) out = out.replace(new RegExp(`(?<![\\p{L}\\d])${esc(n)}(?![\\p{L}\\d])`, "gu"), (m) => tag("N", m));
    for (const [kind, re] of RULES) out = out.replace(re, (m) => tag(kind, m));
    return out;
  };
  const back = (s: string) => s.replace(/⟦[A-Z](\d+)⟧/g, (m, i) => real[Number(i) - 1] ?? m);
  /** Hat das Modell eine Marke erfunden, die es nicht gab? Dann ist die Antwort nicht verwendbar. */
  const intact = (s: string) => [...s.matchAll(/⟦[A-Z](\d+)⟧/g)].every((m) => Number(m[1]) >= 1 && Number(m[1]) <= real.length);
  return { put, back, intact, get count() { return real.length; } };
}

export const MASK_RULE = `- Marken in der Form ⟦B1⟧, ⟦N2⟧, ⟦K3⟧ stehen für Beträge, Namen und Kontodaten. Übernimm jede Marke unverändert an ihrer Stelle, erfinde keine neuen und rechne nicht mit ihnen.`;
