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

export const mailFrom = () => `${BRAND.mailFromName} <${BRAND.mailAddress}>`;
