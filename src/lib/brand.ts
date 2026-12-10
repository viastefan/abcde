/**
 * ZENTRALE MARKEN-STELLE.
 * Der Produktname steht fest: „Schifta" (entschieden am 9. Dez. 2026;
 * Arbeitsname „T-Max" verworfen). Der Name wird NUR hier geführt —
 * UI, Mails, Manifest und PDFs ziehen ihn von hier.
 */
export const BRAND = {
  /** Produktname — an genau einer Stelle gepflegt. */
  name: "Schifta",
  tagline: "Zeiterfassung ohne Zettelwirtschaft.",
  claim: "Zeit + Standort. Einfach erfasst.",
  description:
    "Einstempeln mit einem Tipp: Zeit und Standort erfasst, Pausen inklusive. Für Reinigung, Handwerk und alle, die unterwegs arbeiten.",
  /** Anzeigename im Mail-Absender (Adresse bleibt noreply@festag.app). */
  mailFromName: "Schifta",
  mailAddress: "noreply@festag.app",
  /** Akzentfarbe (System-Blau) — nur für den primären Aktionszustand. */
  accent: "#0a84ff",
} as const;

/**
 * Farbwelt (Nutzer-Vorgabe 9. Dez. 2026, 17:30 Uhr — ersetzt die
 * Verlauf-Linie von 16:18 Uhr vollständig): einfach Weiß, Fast-Schwarz
 * für Text, Grau nur als feine Struktur. Keine Verläufe, keine
 * Farbflächen. Primär-Knöpfe Schwarz. Der einzige Akzent ist das
 * System-Blau (#0a84ff) — sparsam, nur wo eine Funktion ihn braucht
 * (laufende Session, Senden-Knopf).
 *
 * Logo (9. Dez. 2026, 18:28 Uhr): ein runder Kreis voller kleiner
 * Punkte, die sanft wackeln und nie aus dem Kreis laufen
 * (src/lib/logodots.ts + src/components/Logo.tsx; statische Fassung
 * in public/favicon.svg + public/icons/, erzeugt von
 * scripts/gen-logo.mjs). Die frühere „S"-Glyphe ist ersetzt.
 */

export const mailFrom = () => `${BRAND.mailFromName} <${BRAND.mailAddress}>`;
