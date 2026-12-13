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

/**
 * Neukunden-Aktion Ultra (Stefan, 13.12.2026): −20 % für Neukunden.
 * Gilt für jede Firma, die Ultra zum ersten Mal bucht; der Preis wird
 * beim Wechsel an der Firma festgehalten (`ultraRabattProzent`) und
 * bleibt, auch wenn die Aktion später endet. `null` = Aktion aus.
 */
export const ULTRA_NEUKUNDEN_RABATT_PROZENT: number | null = 20;

/** Ultra-Preis nach Rabatt (auf Cent gerundet). */
export function ultraAktionspreis(): number | null {
  if (ULTRA_PREIS_EUR_PRO_PERSON === null || !ULTRA_NEUKUNDEN_RABATT_PROZENT) return ULTRA_PREIS_EUR_PRO_PERSON;
  return Math.round(ULTRA_PREIS_EUR_PRO_PERSON * (100 - ULTRA_NEUKUNDEN_RABATT_PROZENT)) / 100;
}

/** Hat diese Firma Anspruch auf den Neukunden-Preis (oder ihn schon gesichert)? */
export function ultraRabattFuer(
  company: { tarif?: string; ultraJemals?: boolean; ultraRabattProzent?: number } | null | undefined,
): number {
  if (company?.ultraRabattProzent) return company.ultraRabattProzent;
  if (company?.ultraJemals) return 0;
  return ULTRA_NEUKUNDEN_RABATT_PROZENT || 0;
}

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

export function euro(wert: number): string {
  return `${wert.toLocaleString("de-DE", { minimumFractionDigits: wert % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })} €`;
}

function preisLabel(wert: number | null): string {
  if (wert === null) return "Preis folgt in Kürze";
  return `${euro(wert)} im Monat`;
}

export function tarifPreisLabel(): string {
  return preisLabel(TEAM_PREIS_EUR_PRO_PERSON);
}

export function ultraPreisLabel(): string {
  return preisLabel(ULTRA_PREIS_EUR_PRO_PERSON);
}

export function preisLabelFuer(
  id: TarifId,
  company?: { tarif?: string; ultraJemals?: boolean; ultraRabattProzent?: number } | null,
): string {
  if (id === "ultra") {
    const rabatt = ultraRabattFuer(company);
    if (!rabatt || ULTRA_PREIS_EUR_PRO_PERSON === null) return ultraPreisLabel();
    const neu = Math.round(ULTRA_PREIS_EUR_PRO_PERSON * (100 - rabatt)) / 100;
    // Schon gebucht: der gesicherte Preis. Noch nicht: der Aktionspreis mit Vergleich.
    return company?.tarif === "ultra" ? `${euro(neu)} im Monat` : `${euro(neu)} statt ${euro(ULTRA_PREIS_EUR_PRO_PERSON)}, −${rabatt} %`;
  }
  if (id === "team") return tarifPreisLabel();
  return "Kostenlos";
}
