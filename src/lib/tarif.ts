/**
 * Tarife (Stefan, 11.12.2026): Free + Team.
 *
 * ⚠️ PREIS-STELLE: Der endgültige Team-Preis wird von Stefan
 * entschieden — er steht AUSSCHLIESSLICH hier in dieser einen Zeile.
 * Wert eintragen (EUR pro Person/Monat, netto) und alles andere
 * (Anzeige, Upgrade-Fläche, Einstellungen) zieht automatisch nach.
 * Solange der Wert `null` ist, zeigt die App ehrlich „Preis folgt"
 * und die Aktivierung läuft ohne Abrechnung (kein Fake-Kauf).
 */
export const TEAM_PREIS_EUR_PRO_PERSON: number | null = null;

export type TarifId = "free" | "team";

export interface TarifDef {
  id: TarifId;
  name: string;
  claim: string;
  features: string[];
}

export const TARIFE: Record<TarifId, TarifDef> = {
  free: {
    id: "free",
    name: "Free",
    claim: "Für den Start — kostenlos, für immer.",
    features: [
      "Zeiterfassung mit Standort am Schichtstart",
      "Aufgaben, Rundgänge & Berichte",
      "Stundenzettel & Team-Chat",
      "Coins, Pokale & Meilensteine",
    ],
  },
  team: {
    id: "team",
    name: "Team",
    claim: "Alles für wachsende Betriebe.",
    features: [
      "Alles aus Free — ohne Begrenzung",
      "Auto-Einteilung & Verfügbarkeiten",
      "Konnektoren & MCP für deine KI",
      "Prämien verwalten & Rangliste (auf Wunsch)",
      "Kunden-Rolle für Kontrollen & Abnahmen",
    ],
  },
};

export function tarifIdOf(company: { tarif?: string } | null | undefined): TarifId {
  return company?.tarif === "team" ? "team" : "free";
}

export function tarifPreisLabel(): string {
  if (TEAM_PREIS_EUR_PRO_PERSON === null) return "Preis folgt in Kürze";
  return `${TEAM_PREIS_EUR_PRO_PERSON.toLocaleString("de-DE", {
    minimumFractionDigits: TEAM_PREIS_EUR_PRO_PERSON % 1 === 0 ? 0 : 2,
  })} € pro Person / Monat`;
}
