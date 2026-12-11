"use client";

import { useEffect, useState } from "react";

/**
 * Animierte Wechsel-Zeile im Fuß (Stefan, 11.12.2026, 18:39 Uhr):
 * Kurze, positive Schifta-Sätze (max. 4 Wörter) rotieren wie das
 * Wechselwort im Hero — weicher Übergang, ruhiges Tempo. Wort-Verbot
 * „Stempel" ist eingehalten.
 */
const PHRASES = [
  "Bereit für heute.",
  "Alles im Blick.",
  "Dein Team läuft rund.",
  "Zeiten stimmen einfach.",
  "Weniger Zettel, mehr Klarheit.",
  "Rundgang dokumentiert. Fertig.",
  "Feierabend — alles erledigt.",
];

export default function FooterPhrases() {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setIdx((i) => (i + 1) % PHRASES.length), 3000);
    return () => clearInterval(t);
  }, []);
  return (
    <p className="relative h-[24px] overflow-hidden text-[17px] font-bold tracking-tight text-paperfix" aria-live="off">
      {PHRASES.map((p, i) => (
        <span
          key={p}
          aria-hidden={i !== idx}
          className={`absolute left-0 top-0 transition-all duration-500 ${
            i === idx ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"
          }`}
        >
          {p}
        </span>
      ))}
    </p>
  );
}
