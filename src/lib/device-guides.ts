/**
 * Fertige Anleitungen je Geräteart (Stefan, 15.12.2026). Grundlage, die die
 * Leitung am Gerät anpasst; Nello ergänzt sie aus dem Foto um das Modell.
 */
export type GuideTemplate = { kind: string; steps: string[]; care: string[]; safety: string };

export const DEVICE_GUIDES: GuideTemplate[] = [
  { kind: "Staubsauger", steps: ["Kabel und Stecker ansehen, Beutel oder Behälter prüfen.", "Düse wählen: glatt ohne Borsten für Teppich, mit Borsten für harte Böden.", "Von hinten zur Tür saugen, das Kabel bleibt hinter dir.", "Am Stecker ziehen, nie am Kabel, und locker aufwickeln."], care: ["Beutel bei drei Vierteln wechseln", "Filter einmal im Monat ausklopfen", "Haare von der Bürste schneiden"], safety: "Kein Wasser und keine heiße Asche einsaugen." },
  { kind: "Scheuersaugmaschine", steps: ["Warnschild aufstellen und Akku prüfen.", "Frischwasser einfüllen, Mittel mit wenig Schaum dosieren.", "Bürste und Saugfuß absenken, langsam geradeaus fahren.", "Bahnen eine Handbreit überlappen, in Kurven auf Wasser achten.", "Schmutzwasser leeren, Tank offen lassen, Akku laden."], care: ["Sauglippen nach jeder Fahrt abwischen", "Bürste wöchentlich ausspülen", "Tank nie mit Schmutzwasser stehen lassen"], safety: "Nicht auf Rampen abstellen. Vor jedem Handgriff an der Bürste ausschalten." },
  { kind: "Einscheibenmaschine", steps: ["Stiel auf Hüfthöhe einstellen, erst dann einschalten.", "Pad passend zum Boden wählen: je dunkler, desto gröber.", "Stiel leicht anheben, dann läuft sie nach rechts, senken lenkt nach links.", "In Bahnen arbeiten und nie auf einer Stelle stehen.", "Ausschalten, warten bis sie steht, dann kippen und das Pad abnehmen."], care: ["Pads sofort ausspülen und flach trocknen", "Kabel auf Risse prüfen"], safety: "Beide Hände am Griff. Das Kabel bleibt über der Schulter." },
  { kind: "Hochdruckreiniger", steps: ["Wasser anschließen und aufdrehen, bevor du einschaltest.", "Pistole drücken, bis keine Luft mehr kommt.", "Mit Abstand beginnen und langsam näher gehen.", "Ausschalten, Wasser zu, Pistole drücken bis der Druck weg ist."], care: ["Im Winter frostfrei lagern", "Sieb am Wasseranschluss säubern"], safety: "Nie auf Menschen, Tiere oder Steckdosen richten. Schutzbrille und feste Schuhe tragen." },
  { kind: "Dampfreiniger", steps: ["Destilliertes oder Leitungswasser einfüllen, wie auf dem Gerät steht.", "Warten, bis die Lampe Bereitschaft zeigt.", "Erst eine verdeckte Stelle testen.", "Bahn für Bahn, dann mit trockenem Tuch nachwischen.", "Abkühlen lassen, erst danach den Tank öffnen."], care: ["Regelmäßig entkalken", "Tücher nach jedem Einsatz waschen"], safety: "Dampf verbrüht. Tank nie unter Druck öffnen." },
  { kind: "Leiter", steps: ["Holme, Sprossen und Füße ansehen.", "Auf festen, ebenen Boden stellen und ganz öffnen.", "Mit dem Gesicht zur Leiter steigen.", "Lieber einmal mehr umstellen als weit hinauslehnen."], care: ["Einmal im Jahr prüfen und eintragen"], safety: "Nicht auf die obersten zwei Sprossen steigen. Beschädigte Leitern sperren." },
  { kind: "Fahrzeug", steps: ["Einmal herumgehen: Reifen, Licht, Schäden.", "Ladung sichern, Reiniger aufrecht in die Kiste.", "Kilometerstand notieren.", "Nach der Tour leeren, tanken oder laden."], care: ["Ölstand monatlich", "Verbandskasten und Warnweste prüfen"], safety: "Offene Chlor- und Säurebehälter nie im Innenraum fahren." },
];
export const guideFor = (kind: string) => DEVICE_GUIDES.find((g) => g.kind === kind) || (kind === "Bohnermaschine" ? DEVICE_GUIDES[2] : null) || (kind === "Reinigungsmaschine" ? DEVICE_GUIDES[1] : null);
const ARTS = ["staubsauger", "scheuersaugmaschine", "einscheibenmaschine", "hochdruckreiniger", "dampfreiniger", "leiter", "fahrzeug"];
/** Dateiname der Zeichnung unter /geraete (svg fürs Web, png für die Apps). */
export function deviceArt(kind: string): string {
  const k = kind.toLowerCase();
  if (k === "reinigungsmaschine") return "scheuersaugmaschine";
  if (/bohner|einscheib|poliermaschine/.test(k)) return "einscheibenmaschine";
  return ARTS.find((a) => k.includes(a)) || "sonstiges";
}
