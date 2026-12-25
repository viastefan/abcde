/**
 * Tarife (Stefan, 11.12.2026): Free + Plus (intern „team") + Ultra.
 *
 * PREIS JE MITARBEITER (Stefan, 15.12.2026, 20:17 und 20:20 Uhr): Plus 48 €
 * je Mitarbeiter und Monat plus 899 € Einrichtung einmalig; Ultra selbst
 * kalkuliert (gleiches Verhältnis). „Ab 148 / ab 699" gilt als Mindestpreis.
 * Netto, je Monat. DIES IST DIE EINZIGE PREIS-STELLE — Website,
 * Preis-Rechner, Vergleich, App-Tarifkarte und Doku lesen von hier.
 * Rechnung, Annahmen und Vergleich: docs/preise.md.
 *
 *  - Plus:  48 € je Mitarbeiter, ab dem 26. 36 €, mindestens 148 €, Einrichtung 899 €
 *  - Ultra: 69 € je Mitarbeiter, ab dem 26. 52 €, mindestens 699 €, Einrichtung 1.499 €
 *  - KI-Eingabe ist in beiden Tarifen enthalten (kein Add-on).
 *
 * Wer zählt: aktive Kräfte mit Zugang (Mitglieder der Firma mit Rolle
 * Mitarbeiter). Der Inhaber/Admin koordiniert und zählt nicht, Kunden
 * (Rolle client) zählen nicht. Siehe abrechenbareMitarbeiter().
 */
export const TEAM_PREIS_EUR_PRO_PERSON: number | null = 48;
export const ULTRA_PREIS_EUR_PRO_PERSON: number | null = 69;
/** Ab diesem Mitarbeiter (einschließlich) gilt der Staffelpreis. */
export const STAFFEL_AB = 26;
export const TEAM_STAFFEL_EUR = 36;
export const ULTRA_STAFFEL_EUR = 52;
/** Mindestpreis je Firma und Monat (deckt Grundkosten, docs/preise.md). */
export const TEAM_MINDEST_EUR = 148;
export const ULTRA_MINDEST_EUR = 699;
/** Einrichtung, einmalig beim ersten Buchen: Objekte, Team und Pläne übernehmen, Einweisung. */
export const EINRICHTUNG_EUR: Record<"team" | "ultra", number> = { team: 899, ultra: 1499 };

/**
 * Garantie (Stefan, 16.12.2026): Auf der Website kostet die Einrichtung 0 €; stattdessen gibt es
 * eine Garantie für 12 Monate zu 899 € (netto, einmalig beim ersten Buchen). Änderungswünsche des
 * Kunden werden sofort in der App umgesetzt, wenn sie zu den Branchen passen. Nur Anzeige auf der
 * Website: die Abrechnung (billing.ts) läuft weiter über EINRICHTUNG_EUR, bis das entschieden ist.
 */
export const GARANTIE_EUR = 899;
export const GARANTIE_MONATE = 12;

/**
 * Aktion, seit 15.12.2026 AUS (passt nicht zu „Ultra ab 699"): Ultra für Neukunden −20 %. Gilt auf den
 * Preis je Mitarbeiter (12 € → 9,60 €, Staffel und Mindestpreis ebenso).
 * Wer zum ersten Mal zu Ultra wechselt, behält den Rabatt auch nach der
 * Aktion (company.ultraRabattProzent). null = keine Aktion.
 */
export const ULTRA_NEUKUNDEN_RABATT_PROZENT: number | null = null;

/**
 * Jährliche Zahlung (Stefan, 14.12.2026, 01:35 Uhr): 12 Monate nutzen,
 * 10 bezahlen („2 Monate gratis"). Gilt auf den regulären Preis je
 * Mitarbeiter und den Mindestpreis; nicht zusätzlich zur Neukunden-Aktion.
 * Einzige Stelle für den Jahrespreis — hier anpassen.
 */
export const JAHR_BEZAHLTE_MONATE = 10;
/** Monatlicher Gegenwert bei jährlicher Zahlung (auf Cent gerundet). */
export function jahresProMonat(wert: number): number {
  return Math.round((wert * JAHR_BEZAHLTE_MONATE * 100) / 12) / 100;
}

const mitRabatt = (wert: number, prozent: number) => Math.round(wert * (100 - prozent)) / 100;

/** Hat diese Firma Anspruch auf den Neukunden-Preis (oder ihn schon gesichert)? */
export function ultraRabattFuer(
  company: { tarif?: string; ultraJemals?: boolean; ultraRabattProzent?: number } | null | undefined,
): number {
  if (company?.ultraRabattProzent) return company.ultraRabattProzent;
  if (company?.ultraJemals) return 0;
  return ULTRA_NEUKUNDEN_RABATT_PROZENT || 0;
}

/**
 * Neustarter-Rabatt (Stefan, 22.12.2026): 15 % auf Ultra. Angezeigt in der Tarifkarte, eingelöst an der
 * Kasse mit dem Code, bis einschließlich 31.01.2027. Wer Ultra schon hat oder hatte, bekommt ihn nicht angezeigt.
 */
export const NEUSTART = { code: "NEUSTART", prozent: 15, bis: "2027-01-31" } as const;
export const neustartOffen = (now: Date = new Date()): boolean => now.getTime() <= new Date(`${NEUSTART.bis}T23:59:59+01:00`).getTime();
export function neustartFuer(
  company: { tarif?: string; ultraJemals?: boolean; ultraRabattProzent?: number } | null | undefined,
  now: Date = new Date(),
): number {
  if (!neustartOffen(now) || company?.tarif === "ultra" || company?.ultraJemals || company?.ultraRabattProzent) return 0;
  return NEUSTART.prozent;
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
      "Live mit Nello sprechen, freihändig in der App und im Browser",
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

const RANG: Record<TarifId, number> = { free: 0, team: 1, ultra: 2 };

/**
 * Was für eine Person gilt (Stefan, 15.12.2026): der Tarif der Firma, in der
 * sie arbeitet. Wer eingeladen ist, braucht also kein eigenes Abo. Hat die
 * Person selbst Plus gebucht, gilt das bessere von beiden, aber nur für sie:
 * Admin und Kollegen bekommen davon nichts ab.
 */
export function tarifFuer(user: { eigenerTarif?: string } | null | undefined, company: { tarif?: string } | null | undefined): TarifId {
  const firma = tarifIdOf(company);
  const eigen = tarifIdOf({ tarif: user?.eigenerTarif });
  return RANG[eigen] > RANG[firma] ? eigen : firma;
}

/** Woher der Tarif kommt: aus der Firma (zahlt nichts) oder selbst gebucht. Für die Kennzeichnung in allen Apps. */
export function tarifVon(user: { email: string; eigenerTarif?: string }, company: { tarif?: string; ownerEmail?: string } | null | undefined): "firma" | "selbst" | undefined {
  const gilt = tarifFuer(user, company);
  if (gilt === "free") return undefined;
  return gilt === tarifIdOf(company) && company?.ownerEmail !== user.email.toLowerCase() ? "firma" : "selbst";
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


/** Einstiegspreis im Monat (Mindestpreis); Free = 0. */
export function einstieg(id: TarifId): number {
  return id === "ultra" ? ULTRA_MINDEST_EUR : id === "team" ? TEAM_MINDEST_EUR : 0;
}
/** So viele Mitarbeiter deckt der Einstiegspreis. */
export function inklusive(id: "team" | "ultra"): number {
  let n = 1;
  while (n < 10000 && monatspreis(id, n + 1) <= einstieg(id)) n++;
  return n;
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

/** „48 € je Mitarbeiter im Monat", für den Tarif-Stand in der App. */
export function preisLabelFuer(
  id: TarifId,
  company?: { tarif?: string; ultraJemals?: boolean; ultraRabattProzent?: number } | null,
): string {
  if (id === "free") return "Kostenlos";
  const rabatt = id === "ultra" ? ultraRabattFuer(company) : 0;
  const kopf = proKopf(id) ?? 0;
  return `${euro(rabatt ? mitRabatt(kopf, rabatt) : kopf)} je Mitarbeiter im Monat`;
}
