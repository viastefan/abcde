/**
 * ZENTRALE MARKEN-STELLE.
 * Der Produktname steht fest: „Stundello" (Stefan, 17.12.2026, vorher „Schifta";
 * Arbeitsname „T-Max" verworfen). Der Name wird NUR hier geführt —
 * UI, Mails, Manifest und PDFs ziehen ihn von hier.
 */
export const BRAND = {
  /** Produktname — an genau einer Stelle gepflegt. */
  name: "Stundello",
  tagline: "Schichtplanung ohne Zettelwirtschaft.",
  claim: "Zeit + Standort. Einfach erfasst.",
  description:
    "Schicht starten mit einem Tipp: Zeit und Standort erfasst, Pausen inklusive. Für Reinigung, Handwerk und alle, die unterwegs arbeiten.",
  /** Anzeigename + Adresse im Mail-Absender. Stefans Vorgabe (11.12.2026,
      05:17 Uhr): Der Versand läuft ERSTMAL über die Festag-Domain
      (Absender-Adresse auf festag.app, Anzeigename = Produktname), bis
      schifta.app bei Resend verifiziert ist — dann hier zurückstellen. */
  mailFromName: "Stundello",
  mailAddress: "noreply@festag.app",
  /** Akzentfarbe = Primär-Blau des Farbsystems — nur für den primären Aktionszustand. */
  accent: "#1a1916",
} as const;

/**
 * Farbwelt (Nutzer-Vorgabe 9. Dez. 2026, 17:30 Uhr — ersetzt die
 * Verlauf-Linie von 16:18 Uhr vollständig): einfach Weiß, Fast-Schwarz
 * für Text, Grau nur als feine Struktur. Keine Verläufe. Primär-Knöpfe
 * Schwarz. Funktionale Zustände laufen über das Farbsystem aus
 * Bündel 3 (Primär #1a1916, Sekundär #6b6560) — das frühere
 * System-Blau #06885d ist am 11. Dez. 2026 darauf vereinheitlicht.
 *
 * Logo (15. Dez. 2026): nur der Schriftzug „Stundello" in Manrope 800, kein
 * Zeichen. Komponente: src/components/Logo.tsx; alle Icons erzeugt
 * scripts/gen-aven.py (Punkte-Iris). Die Iris gehört allein Nello.
 */

export const mailFrom = () => `${BRAND.mailFromName} <${BRAND.mailAddress}>`;
