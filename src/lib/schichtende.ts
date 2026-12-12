/**
 * Abschluss-Sätze beim SCHICHTENDE (Stefan, 12.12.2026, 11:17 Uhr):
 * Zum Feierabend-Pop-up „Endlich geschafft!" gehört immer ein ANDERER
 * Satz — gleiches Shuffle-Bag-Prinzip wie bei den Start-Sätzen
 * (lib/motivation.ts): Jeder Satz kommt genau einmal dran, bevor der
 * Beutel neu mischt; keine direkte Wiederholung, auch nicht über
 * App-Starts hinweg (Bag im localStorage, eigene Schlüssel).
 * Ton: warm, anerkennend, ruhig — Feierabend darf sich gut anfühlen.
 */
export const SCHLUSS_SAETZE: string[] = [
  "Alles erledigt. Jetzt ist Feierabend — deiner.",
  "Gute Arbeit. Der Rest des Tages gehört dir.",
  "Geschafft — und gut gemacht, wie immer.",
  "Deine Schicht ist im Kasten. Zeit für dich.",
  "Alles an seinem Platz. Du kannst loslassen.",
  "Starke Arbeit heute. Ruh dich aus.",
  "Fertig. Der Feierabend hat dich verdient.",
  "Alles sauber, alles erledigt — alles gut.",
  "Du hast heute wieder den Unterschied gemacht.",
  "Schicht geschafft, Kopf frei. Schönen Feierabend!",
  "Gut gemacht. Morgen ist ein neuer Tag.",
  "Deine Sorgfalt sieht man — auch heute wieder.",
  "Alles erledigt, nichts vergessen. Feierabend!",
  "Heute hast du wieder Räume in Orte verwandelt.",
  "Ausgezeichnete Arbeit. Jetzt: Füße hoch.",
  "Der Tag ist rund — dank dir.",
  "Alles im grünen Bereich. Genieß deinen Abend.",
  "Verlässlich wie immer. Schönen Feierabend!",
  "Deine Arbeit zählt. Heute ganz besonders.",
  "Geschafft! Der Rest des Tages ist deiner.",
  "Alles getan, was zu tun war — und gut.",
  "Ein guter Tag endet mit einem guten Gefühl.",
  "Du kannst stolz auf heute sein.",
  "Alles abgeschlossen. Zeit für die schönen Dinge.",
  "Handwerk mit Herz — heute wieder bewiesen.",
  "Ruhe dich aus. Du hast es dir verdient.",
  "Alles an Ort und Stelle. Feierabend!",
  "Heute lief es — weil du da warst.",
  "Gute Arbeit hinterlässt Spuren. Deine sieht man.",
  "Schicht beendet, alles dokumentiert, alles gut.",
  "Der Abend gehört jetzt dir und deinen Leuten.",
  "Alles erledigt. Ein ruhiges Gewissen inklusive.",
  "Stark gestartet, stark abgeschlossen.",
  "Deine Ruhe und Sorgfalt: heute wieder Gold wert.",
  "Feierabend! Morgen geht es mit frischer Kraft weiter.",
  "Alles geschafft — und das in deinem Tempo.",
];

const BAG_KEY = "schifta:schluss-bag";
const LAST_KEY = "schifta:schluss-last";

/** Nächster Abschluss-Satz ohne direkte Wiederholung (Shuffle-Bag). */
export function naechsterSchlussSatz(): string {
  let bag: number[] = [];
  let last = -1;
  try {
    const raw = window.localStorage.getItem(BAG_KEY);
    if (raw) bag = (JSON.parse(raw) as number[]).filter((n) => Number.isInteger(n) && n >= 0 && n < SCHLUSS_SAETZE.length);
    last = Number(window.localStorage.getItem(LAST_KEY) ?? -1);
  } catch {
    bag = [];
  }
  if (bag.length === 0) {
    bag = SCHLUSS_SAETZE.map((_, i) => i);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    if (bag[0] === last && bag.length > 1) {
      [bag[0], bag[1]] = [bag[1], bag[0]];
    }
  }
  const next = bag.shift()!;
  try {
    window.localStorage.setItem(BAG_KEY, JSON.stringify(bag));
    window.localStorage.setItem(LAST_KEY, String(next));
  } catch {
    /* ohne Storage kommt der Satz einfach aus dem vollen Pool */
  }
  return SCHLUSS_SAETZE[next];
}
