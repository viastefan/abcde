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
  { kind: "Akku-Sauger", steps: ["Akku einsetzen, bis er einrastet.", "Düse passend zum Boden aufstecken.", "Langsam ziehen, nicht drücken, die Walze macht die Arbeit.", "Behälter über dem Mülleimer leeren.", "Zurück an die Ladestation hängen."], care: ["Filter alle zwei Wochen ausspülen und ganz trocknen lassen", "Haare von der Walze schneiden"], safety: "Vor jedem Griff an die Walze ausschalten. Kein Wasser einsaugen." },
  { kind: "Nass-/Trockensauger", steps: ["Prüfen, ob der richtige Filter eingesetzt ist: nass ohne Papierbeutel.", "Düse mit Gummilippe für Wasser, mit Borsten für Trockenes.", "In ruhigen Bahnen absaugen.", "Wird der Ton hell, ist der Tank voll: ausschalten und leeren."], care: ["Tank nach nassem Einsatz ausspülen und offen trocknen lassen", "Schwimmer auf Schmutz prüfen"], safety: "Nichts Heißes, Brennbares oder Ätzendes einsaugen. Stecker nie mit nassen Händen anfassen." },
  { kind: "Kehrmaschine", steps: ["Seitenbesen auf Bodenhöhe stellen.", "Große Teile vorher aufheben.", "Gleichmäßig schieben, Bahnen leicht überlappen.", "Kehrbehälter leeren, bevor er voll ist."], care: ["Fäden und Haare von den Besen schneiden", "Besen nachstellen, wenn Streifen bleiben"], safety: "Nicht in laufende Besen greifen." },
  { kind: "Saugroboter", steps: ["Kabel, Schnüre und kleine Teile vom Boden nehmen.", "Türen öffnen, in die er hinein soll.", "Start drücken und die erste Bahn ansehen.", "Danach Staubbehälter leeren und auf die Station stellen."], care: ["Bürste und Räder wöchentlich von Haaren befreien", "Sensoren trocken abwischen"], safety: "Treppen und nasse Böden sperren." },
  { kind: "Reinigungswagen", steps: ["Tücher nach Farben einsortieren, saubere oben.", "Eimer füllen, Mittel nach Etikett dosieren.", "Wagen so abstellen, dass Fluchtwege frei bleiben.", "Am Ende Schmutzwasser leeren und Müllsack wechseln."], care: ["Rollen und Griffe wöchentlich abwischen", "Presse ausspülen"], safety: "Mittel nie offen stehen lassen, schon gar nicht in Kita und Praxis." },
];
export const guideFor = (kind: string) => DEVICE_GUIDES.find((g) => g.kind === kind) || (kind === "Bohnermaschine" ? DEVICE_GUIDES[2] : null) || (kind === "Reinigungsmaschine" ? DEVICE_GUIDES[1] : null);

/**
 * Bild je Geräteart (Stefan, 31.12.2026, 21:55): eigene 3D-Entwürfe unter /geraete/3d (scripts/neu/geraete.py).
 * Dieselbe Zuordnung steht in der iPhone-App (`DeviceLook.swift`). Die Art zählt zuerst, der Name verfeinert.
 */
const REGELN: [RegExp, string][] = [
  [/robot/, "saugroboter"], [/akku[- ]?(stiel)?[- ]?(staub)?sauger|stielsauger|handsauger|dyson v ?\d/, "akkusauger"],
  [/scheuer|reinigungsmaschine|bodenmaschine/, "scheuersaugmaschine"], [/einscheib|bohner|polier/, "einscheibenmaschine"],
  [/nass|wassersauger/, "nasssauger"], [/kehr/, "kehrmaschine"], [/hochdruck/, "hochdruckreiniger"], [/dampf/, "dampfreiniger"],
  [/leiter|tritt/, "leiter"], [/fahrzeug|transporter|kastenwagen|\bauto\b|\bvan\b|\bbus\b/, "fahrzeug"], [/wagen/, "reinigungswagen"], [/saug/, "staubsauger"],
];
const treffer = (t?: string) => REGELN.find(([r]) => r.test((t || "").toLowerCase()))?.[1];
export function deviceArt(kind?: string, name?: string): string {
  const k = treffer(kind), n = treffer(name);
  if (k === "staubsauger" && n && ["akkusauger", "nasssauger", "saugroboter"].includes(n)) return n;
  return k || n || "sonstiges";
}
export const deviceKnown = (kind?: string, name?: string) => deviceArt(kind, name) !== "sonstiges";
