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
  /** Anzeigename + Adresse im Mail-Absender. stundello.com ist seit
      28.12.2026 bei Resend bestätigt. Lehnt Resend die Adresse ab, geht
      die Mail über die Ersatzadresse raus (lib/mailqueue), damit
      Anmelde-Codes immer ankommen. */
  mailFromName: "Stundello",
  mailAddress: process.env.MAIL_ADDRESS || "noreply@stundello.com",
  mailAddressFallback: "noreply@festag.app",
  /** Akzentfarbe = Primär-Blau des Farbsystems — nur für den primären Aktionszustand. */
  accent: "#121314",
} as const;

/**
 * Farbwelt (Nutzer-Vorgabe 9. Dez. 2026, 17:30 Uhr — ersetzt die
 * Verlauf-Linie von 16:18 Uhr vollständig): einfach Weiß, Fast-Schwarz
 * für Text, Grau nur als feine Struktur. Keine Verläufe. Primär-Knöpfe
 * Schwarz. Funktionale Zustände laufen über das Farbsystem aus
 * Bündel 3 (Primär #121314, Sekundär #6b6560) — das frühere
 * System-Blau #48463f ist am 11. Dez. 2026 darauf vereinheitlicht.
 *
 * Logo (15. Dez. 2026): nur der Schriftzug „Stundello" in Manrope 800, kein
 * Zeichen. Komponente: src/components/Logo.tsx; alle Icons erzeugt
 * scripts/gen-aven.py (Punkte-Iris). Die Iris gehört allein Nello.
 */

export const mailFrom = (address: string = BRAND.mailAddress, name: string = BRAND.mailFromName) => `${name} <${address}>`;
