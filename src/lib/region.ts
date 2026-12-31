/**
 * Land und Region einer Firma (Stefan, 15.12.2026): Deutschland, Österreich,
 * Schweiz mit Bundesland oder Kanton. Danach richten sich Feiertage, Pausen,
 * Ruhezeiten und das Wissen in der App. Keine Server-Importe, damit Browser
 * und Server dieselbe Quelle nutzen.
 */
export type Country = "DE" | "AT" | "CH";
export type Region = { country: Country; state: string };

export const COUNTRIES: { id: Country; name: string; stateWord: string }[] = [
  { id: "DE", name: "Deutschland", stateWord: "Bundesland" },
  { id: "AT", name: "Österreich", stateWord: "Bundesland" },
  { id: "CH", name: "Schweiz", stateWord: "Kanton" },
];

export const STATES: Record<Country, [string, string][]> = {
  DE: [["BW", "Baden-Württemberg"], ["BY", "Bayern"], ["BE", "Berlin"], ["BB", "Brandenburg"], ["HB", "Bremen"], ["HH", "Hamburg"], ["HE", "Hessen"], ["MV", "Mecklenburg-Vorpommern"], ["NI", "Niedersachsen"], ["NW", "Nordrhein-Westfalen"], ["RP", "Rheinland-Pfalz"], ["SL", "Saarland"], ["SN", "Sachsen"], ["ST", "Sachsen-Anhalt"], ["SH", "Schleswig-Holstein"], ["TH", "Thüringen"]],
  AT: [["1", "Burgenland"], ["2", "Kärnten"], ["3", "Niederösterreich"], ["4", "Oberösterreich"], ["5", "Salzburg"], ["6", "Steiermark"], ["7", "Tirol"], ["8", "Vorarlberg"], ["9", "Wien"]],
  CH: [["AG", "Aargau"], ["AI", "Appenzell Innerrhoden"], ["AR", "Appenzell Ausserrhoden"], ["BE", "Bern"], ["BL", "Basel-Landschaft"], ["BS", "Basel-Stadt"], ["FR", "Freiburg"], ["GE", "Genf"], ["GL", "Glarus"], ["GR", "Graubünden"], ["JU", "Jura"], ["LU", "Luzern"], ["NE", "Neuenburg"], ["NW", "Nidwalden"], ["OW", "Obwalden"], ["SG", "St. Gallen"], ["SH", "Schaffhausen"], ["SO", "Solothurn"], ["SZ", "Schwyz"], ["TG", "Thurgau"], ["TI", "Tessin"], ["UR", "Uri"], ["VD", "Waadt"], ["VS", "Wallis"], ["ZG", "Zug"], ["ZH", "Zürich"]],
};

/**
 * Orte, in denen andere Feiertage gelten als im übrigen Land (Prüfung 31.12.2026, 19.2 und 19.3). Mariä Himmelfahrt ist in Bayern nur in Gemeinden
 * mit überwiegend katholischer Bevölkerung frei, in Nürnberg, Fürth, Erlangen oder Bayreuth zum Beispiel nicht. Augsburg hat zusätzlich das
 * Friedensfest am 8. August (Art. 1 BayFTG). Eigene Liste, damit die Website weiter von 16 Bundesländern spricht.
 */
const LOCAL: Partial<Record<Country, [string, string][]>> = { DE: [["BY-N", "Bayern ohne 15. August"], ["BY-A", "Bayern, Stadt Augsburg"]] };

/** Alles, was man wählen kann: die Länder, dahinter ihre Ausnahmen. */
export const choicesOf = (c: Country): [string, string][] => STATES[c].flatMap(([id, name]) => [[id, name] as [string, string], ...(LOCAL[c] || []).filter(([x]) => x.startsWith(`${id}-`))]);
/** „BY-A" gehört zu „BY". */
export const baseState = (state: string): string => state.split("-")[0];

/** Stand vor der Auswahl: so rechnete Stundello bisher. */
export const DEFAULT_REGION: Region = { country: "DE", state: "BY" };

export function cleanRegion(v: unknown): Region | null {
  const r = v as { country?: unknown; state?: unknown } | null;
  const country = r?.country as Country;
  if (country !== "DE" && country !== "AT" && country !== "CH") return null;
  const state = String(r?.state || "").toUpperCase();
  return choicesOf(country).some(([id]) => id === state) ? { country, state } : null;
}

export const stateName = (r: Region) => choicesOf(r.country).find(([id]) => id === r.state)?.[1] || "";
export const countryName = (c: Country) => COUNTRIES.find((x) => x.id === c)!.name;

/** Arbeitszeit-Regeln für Hinweise in der App. Stand 15.12.2026. */
export const RULES: Record<Country, { restHours: number; weeklyCap: number; dayMax: number; breaks: [number, number][]; law: string }> = {
  // [ab mehr als Minuten Arbeit, Pause in Minuten], längste zuerst
  DE: { restHours: 11, weeklyCap: 48, dayMax: 10, breaks: [[540, 45], [360, 30]], law: "Arbeitszeitgesetz (ArbZG)" },
  AT: { restHours: 11, weeklyCap: 48, dayMax: 12, breaks: [[360, 30]], law: "Arbeitszeitgesetz (AZG)" },
  CH: { restHours: 11, weeklyCap: 50, dayMax: 12.5, breaks: [[540, 60], [420, 30], [330, 15]], law: "Arbeitsgesetz (ArG)" },
};

/** Gesetzliche Mindestpause für eine Arbeitsdauer. */
export function breakFor(workMinutes: number, country: Country = "DE"): number {
  return RULES[country].breaks.find(([over]) => workMinutes > over)?.[1] || 0;
}

/* Im Browser: die Region der Firma, damit Kalender und Hinweise sie ohne
   Umweg kennen. Auf dem Server wird sie immer mitgegeben. */
let active: Region | null = null;
export function activeRegion(): Region {
  if (active) return active;
  if (typeof window !== "undefined") {
    try {
      const r = cleanRegion(JSON.parse(localStorage.getItem("schifta:region") || "null"));
      if (r) return (active = r);
    } catch {
      /* egal */
    }
  }
  return DEFAULT_REGION;
}
export function setActiveRegion(r: Region): void {
  const same = active?.country === r.country && active?.state === r.state;
  active = r;
  if (typeof window === "undefined" || same) return;
  try {
    localStorage.setItem("schifta:region", JSON.stringify(r));
  } catch {
    /* egal */
  }
  window.dispatchEvent(new Event("schifta:region"));
}
