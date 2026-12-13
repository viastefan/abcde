/**
 * Tarife (Stefan, 11.12.2026): Free + Plus (intern „team") + Ultra.
 *
 * PREIS PRO MITARBEITER (Anweisung Stefan, 13.12.2026 — ersetzt die
 * Pauschalen 148 €/899 € je Betrieb): Abgerechnet wird je aktiver
 * Kraft und Monat, netto. DIES IST DIE EINZIGE PREIS-STELLE — Website,
 * Preis-Rechner, Vergleich, App-Tarifkarte und Doku lesen von hier.
 * Rechnung, Annahmen und Vergleich: docs/preise.md.
 *
 *  - Plus:  8 € je Mitarbeiter, ab dem 26. Mitarbeiter 6 €, mind. 49 €
 *  - Ultra: 12 € je Mitarbeiter, ab dem 26. Mitarbeiter 9 €, mind. 79 €
 *  - KI-Eingabe ist in beiden Tarifen enthalten (kein Add-on).
 *
 * Wer zählt: aktive Kräfte mit Zugang (Mitglieder der Firma mit Rolle
 * Mitarbeiter). Der Inhaber/Admin koordiniert und zählt nicht, Kunden
 * (Rolle client) zählen nicht. Siehe abrechenbareMitarbeiter().
 */
export const TEAM_PREIS_EUR_PRO_PERSON: number | null = 8;
export const ULTRA_PREIS_EUR_PRO_PERSON: number | null = 12;
/** Ab diesem Mitarbeiter (einschließlich) gilt der Staffelpreis. */
export const STAFFEL_AB = 26;
export const TEAM_STAFFEL_EUR = 6;
export const ULTRA_STAFFEL_EUR = 9;
/** Mindestpreis je Firma und Monat (deckt Grundkosten, docs/preise.md). */
export const TEAM_MINDEST_EUR = 49;
export const ULTRA_MINDEST_EUR = 79;

/**
 * Vergleichswerte PlanD (öffentliche Angaben, Stand 13.12.2026):
 * PlanD nennt keine Preise auf der Website; die einzige öffentliche
 * Zahl ist „rund 10 € pro Mitarbeiter und Monat" (Handwerksblatt),
 * die KI-Assistentin „Paula" kostet ab 99 € im Monat zusätzlich.
 * Darum überall als SCHÄTZUNG gekennzeichnet.
 */
export const PLAND_SCHAETZUNG = {
  eurProMitarbeiter: 10,
  kiAddonEur: 99,
  stand: "13.12.2026",
  quelle: "Handwerksblatt (rund 10 € je Mitarbeiter); PlanD-Website (Paula ab 99 €)",
} as const;

/**
 * Aktion (Stefan, 13.12.2026): Ultra für Neukunden −20 %. Gilt auf den
 * Preis je Mitarbeiter (12 € → 9,60 €, Staffel und Mindestpreis ebenso).
 * Wer zum ersten Mal zu Ultra wechselt, behält den Rabatt auch nach der
 * Aktion (company.ultraRabattProzent). null = keine Aktion.
 */
export const ULTRA_NEUKUNDEN_RABATT_PROZENT: number | null = 20;

const mitRabatt = (wert: number, prozent: number) => Math.round(wert * (100 - prozent)) / 100;

/** Ultra-Preis je Mitarbeiter nach Rabatt. */
export function ultraAktionspreis(): number | null {
  if (ULTRA_PREIS_EUR_PRO_PERSON === null || !ULTRA_NEUKUNDEN_RABATT_PROZENT) return ULTRA_PREIS_EUR_PRO_PERSON;
  return mitRabatt(ULTRA_PREIS_EUR_PRO_PERSON, ULTRA_NEUKUNDEN_RABATT_PROZENT);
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
      "Schichtstart mit Standort am Einsatzort",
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
      "KI inklusive: Einsätze, Aufgaben und Nachrichten in einem Satz anlegen",
      "Live-Anpassung: Wunsch in die App schreiben, wir bauen ihn ein",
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
      "Live-Anpassung mit Vorrang: deine Wünsche zuerst",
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

/** Preis je Mitarbeiter eines Tarifs (null = Free). */
export function proKopf(id: TarifId): number | null {
  if (id === "ultra") return ULTRA_PREIS_EUR_PRO_PERSON;
  if (id === "team") return TEAM_PREIS_EUR_PRO_PERSON;
  return null;
}

/**
 * Monatspreis eines Tarifs für n abrechenbare Mitarbeiter (netto, €).
 * Staffel: die ersten 25 zum vollen Preis, jeder weitere zum Staffelpreis;
 * nie unter dem Mindestpreis. Free = 0.
 */
export function monatspreis(id: TarifId, mitarbeiter: number, rabattProzent = 0): number {
  const n = Math.max(0, Math.floor(Number.isFinite(mitarbeiter) ? mitarbeiter : 0));
  if (id === "free") return 0;
  const voll = id === "ultra" ? ULTRA_PREIS_EUR_PRO_PERSON ?? 0 : TEAM_PREIS_EUR_PRO_PERSON ?? 0;
  const staffel = id === "ultra" ? ULTRA_STAFFEL_EUR : TEAM_STAFFEL_EUR;
  const mindest = id === "ultra" ? ULTRA_MINDEST_EUR : TEAM_MINDEST_EUR;
  const vollAnzahl = Math.min(n, STAFFEL_AB - 1);
  const rest = Math.max(0, n - (STAFFEL_AB - 1));
  const preis = Math.max(mindest, vollAnzahl * voll + rest * staffel);
  return id === "ultra" && rabattProzent > 0 ? mitRabatt(preis, rabattProzent) : preis;
}

/** Geschätzter PlanD-Monatspreis (ohne/mit KI-Add-on) — nur zum Vergleich. */
export function plandSchaetzung(mitarbeiter: number, mitKi: boolean): number {
  const n = Math.max(0, Math.floor(mitarbeiter));
  return n * PLAND_SCHAETZUNG.eurProMitarbeiter + (mitKi ? PLAND_SCHAETZUNG.kiAddonEur : 0);
}

/** Euro-Betrag deutsch formatiert, ohne Nachkommastellen bei glatten Werten. */
export function euro(wert: number): string {
  return `${wert.toLocaleString("de-DE", { minimumFractionDigits: wert % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })} €`;
}

/**
 * Abrechenbare Mitarbeiter einer Firma: aktive Kräfte mit Zugang.
 * Inhaber/Admins (role „lead" ohne Mitgliedschaft) und Kunden
 * (memberRole „client") zählen nicht. Wer die Firma verlassen hat bzw.
 * entfernt wurde, trägt keine companyId mehr und zählt damit nicht.
 */
export function abrechenbareMitarbeiter(
  mitglieder: { companyId?: string; memberRole?: string; role?: string }[],
  companyId: string,
): number {
  return mitglieder.filter(
    (m) => m.companyId === companyId && (m.memberRole ?? "worker") === "worker",
  ).length;
}

function preisLabel(wert: number | null): string {
  if (wert === null) return "Kostenlos";
  return `${euro(wert)} je Mitarbeiter im Monat`;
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
    const neu = mitRabatt(ULTRA_PREIS_EUR_PRO_PERSON, rabatt);
    // Schon gebucht: der gesicherte Preis. Noch nicht: Aktionspreis mit Vergleich.
    return company?.tarif === "ultra"
      ? `${euro(neu)} je Mitarbeiter im Monat`
      : `${euro(neu)} statt ${euro(ULTRA_PREIS_EUR_PRO_PERSON)} je Mitarbeiter, −${rabatt} %`;
  }
  if (id === "team") return tarifPreisLabel();
  return "Kostenlos";
}
