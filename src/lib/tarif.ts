/**
 * Tarife (Stefan, 11.12.2026): Free + Team + Ultra.
 *
 * ⚠️ PREIS-STELLE: Die endgültigen Preise werden von Stefan
 * entschieden — sie stehen AUSSCHLIESSLICH hier in diesen Zeilen.
 * Wert eintragen (EUR pro Person/Monat, netto) und alles andere
 * (Anzeige, Upgrade-Fläche, Einstellungen) zieht automatisch nach.
 * Solange ein Wert `null` ist, zeigt die App ehrlich „Preis folgt"
 * und die Aktivierung läuft ohne Abrechnung (kein Fake-Kauf).
 */
// Stefan, 13.12.2026: Plus 148 € und Ultra 899 € im Monat — je Betrieb,
// netto. (Namen der Konstanten bleiben, damit alle Stellen weiterlaufen.)
export const TEAM_PREIS_EUR_PRO_PERSON: number | null = 148;
export const ULTRA_PREIS_EUR_PRO_PERSON: number | null = 899;

export type TarifId = "free" | "team" | "ultra";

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
      "Laufende Updates inklusive",
    ],
  },
  team: {
    id: "team",
    name: "Plus",
    claim: "Alles für wachsende Betriebe.",
    features: [
      "Alles aus Free — ohne Begrenzung",
      "KI-Eingabe: Einsätze, Aufgaben und Nachrichten in einem Satz anlegen",
      "Laufende Updates & Fortentwicklung inklusive",
      "Verfügbarkeiten & Einsatz-Planung",
      "Konnektoren & MCP für deine KI",
      "Prämien verwalten & Rangliste (auf Wunsch)",
      "Kunden-Rolle für Kontrollen & Abnahmen",
    ],
  },
  ultra: {
    id: "ultra",
    name: "Ultra",
    claim: "Der Betrieb plant sich selbst.",
    features: [
      "Alles aus Plus",
      "KI plant den ganzen Zeitraum und teilt direkt ein",
      "Laufende Updates & Fortentwicklung inklusive",
      "Auto-Einteilung — der Plan entsteht automatisch aus den Verfügbarkeiten",
      "Ausfall-Ersatz automatisch — der Nächste, der kann, wird nachgeschoben",
      "Auto-Switch — die App wechselt automatisch ins passende Projekt",
    ],
  },
};

export function tarifIdOf(company: { tarif?: string } | null | undefined): TarifId {
  if (company?.tarif === "ultra") return "ultra";
  if (company?.tarif === "team") return "team";
  return "free";
}

/** Auto-Einteilung ist Ultra-exklusiv (Stefan, 11.12.2026, 20:27 Uhr). */
export function hatAutoEinteilung(company: { tarif?: string } | null | undefined): boolean {
  return tarifIdOf(company) === "ultra";
}

function preisLabel(wert: number | null): string {
  if (wert === null) return "Preis folgt in Kürze";
  return `${wert.toLocaleString("de-DE", {
    minimumFractionDigits: wert % 1 === 0 ? 0 : 2,
  })} € im Monat`;
}

export function tarifPreisLabel(): string {
  return preisLabel(TEAM_PREIS_EUR_PRO_PERSON);
}

export function ultraPreisLabel(): string {
  return preisLabel(ULTRA_PREIS_EUR_PRO_PERSON);
}

export function preisLabelFuer(id: TarifId): string {
  if (id === "ultra") return ultraPreisLabel();
  if (id === "team") return tarifPreisLabel();
  return "Kostenlos";
}
