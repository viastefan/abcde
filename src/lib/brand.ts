/**
 * ZENTRALE MARKEN-STELLE.
 * Der Produktname steht fest: „Schifta" (entschieden am 9. Dez. 2026;
 * Arbeitsname „T-Max" verworfen). Der Name wird NUR hier geführt —
 * UI, Mails, Manifest und PDFs ziehen ihn von hier.
 */
export const BRAND = {
  /** Produktname — an genau einer Stelle gepflegt. */
  name: "Schifta",
  tagline: "Schichtplanung ohne Zettelwirtschaft.",
  claim: "Zeit + Standort. Einfach erfasst.",
  description:
    "Schicht starten mit einem Tipp: Zeit und Standort erfasst, Pausen inklusive. Für Reinigung, Handwerk und alle, die unterwegs arbeiten.",
  /** Anzeigename + Adresse im Mail-Absender. Stefans Vorgabe (11.12.2026,
      05:17 Uhr): Der Versand läuft ERSTMAL über die Festag-Domain
      (Absender-Adresse auf festag.app, Anzeigename = Produktname), bis
      schifta.app bei Resend verifiziert ist — dann hier zurückstellen. */
  mailFromName: "Schifta",
  mailAddress: "noreply@festag.app",
  /** Akzentfarbe = Primär-Blau des Farbsystems — nur für den primären Aktionszustand. */
  accent: "#127a4c",
} as const;

/**
 * Farbwelt (Nutzer-Vorgabe 9. Dez. 2026, 17:30 Uhr — ersetzt die
 * Verlauf-Linie von 16:18 Uhr vollständig): einfach Weiß, Fast-Schwarz
 * für Text, Grau nur als feine Struktur. Keine Verläufe. Primär-Knöpfe
 * Schwarz. Funktionale Zustände laufen über das Farbsystem aus
 * Bündel 3 (Primär #127a4c, Sekundär #7763B4) — das frühere
 * System-Blau #0a84ff ist am 11. Dez. 2026 darauf vereinheitlicht.
 *
 * Logo (Entscheidung 11. Dez. 2026): das S-Band-Zeichen aus Stefans
 * Vorlage — zwei schwarze Band-Teile mit weissem Schlitz über dem
 * breiten Schriftzug „schifta", einfarbig Fast-Schwarz auf Creme/Weiß.
 * Kanonische Vektor-Daten: src/lib/logomark.ts; Komponente:
 * src/components/Logo.tsx; statische Dateien (public/brand/,
 * public/favicon.svg, public/icons/, OG-Bild) erzeugen
 * scripts/gen-logo.mjs + scripts/gen-logo-png.mjs. Das Punkte-Uhr-Logo
 * aus dem Marken-Paket ist verworfen (liegt nur noch dort als
 * verworfene Variante, nicht mehr im Produkt).
 */

export const mailFrom = () => `${BRAND.mailFromName} <${BRAND.mailAddress}>`;
