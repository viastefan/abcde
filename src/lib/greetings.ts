/**
 * Begrüßungs-Pool (Ansage Stefan, 12.12.2026, 19:22 Uhr):
 * Die Dashboard-Begrüßung ist ab jetzt IMMER genau EIN kurzer Satz.
 * Statt zusammengesetzter Zustands-Sätze gibt es diesen Pool von
 * exakt 500 Sätzen, gruppiert nach Lage (Tageszeit × Schicht-Zustand
 * × Team × Aufgaben). Die Auswahl in /api/greeting erkennt die Lage
 * aus den echten Daten wie bisher und zieht einen Satz aus der
 * passenden Gruppe — ohne Wiederholung in Folge (die zuletzt
 * gezeigte Begrüßung wird ausgeschlossen).
 *
 * Regeln für neue Sätze (beim Pflegen einhalten):
 * - Genau EIN Satz: ein Schlusspunkt/Ausrufezeichen, keine weiteren
 *   Satzenden im Inneren (keine Abkürzungen wie „z. B.").
 * - Positiv motivierend (Produkt-Prinzip), korrekte Großschreibung.
 * - Kurz: Anrede + Satz ≈ max. 48 Zeichen — die Headline läuft auf
 *   höchstens ZWEI Zeilen (Regel Stefan, 12.12.2026, 14:14 Uhr).
 *   Nach der Anrede höchstens 23 Zeichen, sonst fällt der Satz raus.
 * - Das Wort „Stempel/stempeln" und das Wort „Macher" kommen in
 *   Stundello-Texten NIRGENDS vor (Wort-Verbote).
 * - Keine erfundenen Fakten (kein Wetter, keine Orte ohne Daten).
 *
 * Platzhalter (werden von der Route mit echten Daten gefüllt; Sätze
 * mit Platzhaltern kommen nur in die Auswahl, wenn der Wert da ist):
 *   {anrede}  „Guten Morgen" / „Guten Tag" / „Guten Abend" / „Hallo"
 *   {zeit}    Uhrzeit „HH:MM" (Schicht-Start / Einsatz-Beginn)
 *   {ort}     Objekt-/Einsatzname aus den echten Daten
 *   {name}    Vorname einer Person (z. B. Krankmeldung)
 *   {x} {y}   echte Zähler (im Einsatz von erwartet, Bereiche …)
 *
 * Das 👋-Icon rendert die Home VOR dem Satz (nie am Satzende) —
 * deshalb steht es in keinem Satz dieses Pools.
 */

export type GreetingGroup =
  | "morgen"
  | "morgen-laeuft"
  | "morgen-start"
  | "tag"
  | "tag-laeuft"
  | "pause"
  | "abend"
  | "abend-laeuft"
  | "nacht"
  | "feierabend"
  | "erledigt"
  | "fortschritt"
  | "team-voll"
  | "team-teil"
  | "problem"
  | "montag"
  | "wochenende";

export type GreetingFills = {
  anrede: string;
  zeit?: string;
  ort?: string;
  name?: string;
  x?: number;
  y?: number;
};

export const GREETING_POOL: Record<GreetingGroup, string[]> = {
  // ── Morgen (5–11 Uhr), kein besonderer Zustand ───────────────────
  morgen: [
    "Guten Morgen, schön, dass du da bist.",
    "Guten Morgen, der Tag gehört dir.",
    "Guten Morgen, heute wird ein guter Tag.",
    "Guten Morgen, gut geschlafen, hoffe ich.",
    "Guten Morgen, frisch ans Werk.",
    "Guten Morgen, neuer Tag, neue Chance.",
    "Guten Morgen, alles ist noch möglich heute.",
    "Guten Morgen, starte in deinem Tempo.",
    "Guten Morgen, der Kaffee wirkt schon.",
    "Guten Morgen, jeder kleine Schritt zählt.",
    "Guten Morgen, du hast alles im Griff.",
    "Guten Morgen, ein ruhiger Start in den Tag.",
    "Guten Morgen, heute geht was.",
    "Guten Morgen, bereit für einen starken Tag.",
    "Guten Morgen, ein frischer Start wartet.",
    "Guten Morgen, nimm dir Zeit für den Anfang.",
    "Guten Morgen, heute wird geliefert.",
    "Guten Morgen, klein anfangen, groß enden.",
    "Guten Morgen, dein Tag, deine Regeln.",
    "Guten Morgen, alles auf Anfang, alles offen.",
    "Guten Morgen, gut, dass es dich gibt.",
    "Guten Morgen, auf dich kommt es an.",
    "Guten Morgen, ein Tag voller Möglichkeiten.",
    "Guten Morgen, los geht es, ganz entspannt.",
    "Guten Morgen, du bist früher dran als viele.",
    "Guten Morgen, heute läuft es rund.",
    "Guten Morgen, Schritt für Schritt.",
    "Guten Morgen, ein starker Tag ruft.",
    "Guten Morgen, heute wird gut, versprochen.",
    "Guten Morgen, willkommen zurück.",
    "Guten Morgen, bereit, wenn du es bist.",
    "Guten Morgen, der frühe Vogel grüßt dich.",
    "Guten Morgen, gut zum Anfangen.",
    "Guten Morgen, Energie für heute.",
    "Guten Morgen, heute wird es leicht.",
    "Guten Morgen, der erste Schritt zählt.",
    "Guten Morgen, du schaffst das heute.",
    "Guten Morgen, ein Lächeln zum Start.",
    "Guten Morgen, was du draus machst, zählt.",
    "Guten Morgen, dein Tag, dein Geschmack.",
  ],
  // ── Morgen, eigene Schicht läuft ─────────────────────────────────
  "morgen-laeuft": [
    "Guten Morgen, läuft seit {zeit} Uhr.",
    "Guten Morgen, du bist schon mittendrin.",
    "Guten Morgen, der Start ist geschafft.",
    "Guten Morgen, läuft bei dir, weiter so.",
    "Guten Morgen, schon gut im Fluss.",
    "Guten Morgen, erste Schritte sind getan.",
    "Guten Morgen, du bist voll im Tag.",
    "Guten Morgen, weiter geht es, stark.",
    "Guten Morgen, seit {zeit} Uhr dran.",
    "Guten Morgen, der Anfang lief wie geplant.",
    "Guten Morgen, du hältst den Laden.",
    "Guten Morgen, schon richtig was geschafft.",
    "Guten Morgen, Einsatz läuft, alles ruhig.",
    "Guten Morgen, mittendrin dabei.",
    "Guten Morgen, der Tag trägt dich schon.",
    "Guten Morgen, gut gestartet, gut dabei.",
    "Guten Morgen, deine Runde läuft.",
    "Guten Morgen, seit {zeit} Uhr läuft es rund.",
    "Guten Morgen, du bist der Motor.",
    "Guten Morgen, alles im Fluss, weiter so.",
    "Guten Morgen, das Schwerste ist vorbei.",
    "Guten Morgen, schon warm gelaufen.",
    "Guten Morgen, dein Tag läuft auf Kurs.",
    "Guten Morgen, weiter so, das wird gut.",
    "Guten Morgen, die Schicht läuft, du auch.",
    "Guten Morgen, seit {zeit} Uhr voll dabei.",
    "Guten Morgen, gut drin, bleib dran.",
    "Guten Morgen, der Morgen gehört dir.",
    "Guten Morgen, alles läuft nach Plan.",
    "Guten Morgen, du gibst den Takt vor.",
    "Guten Morgen, voll mittendrin.",
    "Guten Morgen, starker Start, weiter so.",
    "Guten Morgen, läuft, läuft, läuft bei dir.",
    "Guten Morgen, erste Hürde genommen.",
    "Guten Morgen, voll im Einsatz, alles gut.",
  ],
  // ── Einsatz/Schicht startet heute noch ───────────────────────────
  "morgen-start": [
    "{anrede}, um {zeit} Uhr geht es los.",
    "{anrede}, Start um {zeit} Uhr.",
    "{anrede}, bald geht es los: {zeit} Uhr.",
    "{anrede}, Einsatz {zeit}, bereit.",
    "{anrede}, dein Tag ab {zeit} Uhr.",
    "{anrede}, bis {zeit} Uhr ist noch Zeit.",
    "{anrede}, {ort} ruft.",
    "{anrede}, {ort} ab {zeit}.",
    "{anrede}, heute {ort}.",
    "{anrede}, gleich geht es los, stark.",
    "{anrede}, ein ruhiger Start wartet.",
    "{anrede}, heute zählt {ort}.",
    "{anrede}, {zeit} Uhr bist du dran.",
    "{anrede}, alles bereit für {zeit} Uhr.",
    "{anrede}, Tag startet {zeit} Uhr.",
    "{anrede}, Vorfreude auf {zeit} Uhr.",
    "{anrede}, Ziel: {ort}.",
    "{anrede}, bis {zeit} Uhr Luft, dann los.",
    "{anrede}, dein Einsatz startet bald.",
    "{anrede}, um {zeit} Uhr heißt es: los.",
    "{anrede}, ein guter Einsatztag wartet.",
    "{anrede}, bereit für {ort}.",
    "{anrede}, der Plan: {zeit} Uhr Start.",
    "{anrede}, gleich zählt es, du packst es.",
    "{anrede}, Einsatz naht, bereit.",
    "{anrede}, Beginn {zeit} Uhr.",
    "{anrede}, {ort} freut sich.",
    "{anrede}, durchatmen vor Start.",
    "{anrede}, heute geht es wieder rund.",
    "{anrede}, bereit für {zeit} Uhr.",
  ],
  // ── Tag (11–18 Uhr), kein besonderer Zustand ─────────────────────
  tag: [
    "Guten Tag, schön, dass du da bist.",
    "Guten Tag, der Tag läuft, du auch.",
    "Guten Tag, alles im grünen Bereich.",
    "Guten Tag, heute geht noch was.",
    "Guten Tag, du bist gut im Tag.",
    "Guten Tag, ein starker Tag bisher.",
    "Guten Tag, weiter geht es.",
    "Guten Tag, du hast alles im Blick.",
    "Guten Tag, die Hälfte ist fast geschafft.",
    "Guten Tag, bleib in deinem Rhythmus.",
    "Guten Tag, heute läuft es für dich.",
    "Guten Tag, gut, dass du da bist.",
    "Guten Tag, ein Tag nach Plan.",
    "Guten Tag, du machst das richtig gut.",
    "Guten Tag, alles unter Kontrolle.",
    "Guten Tag, Nachmittag kommt.",
    "Guten Tag, stark, wie du das machst.",
    "Guten Tag, heute ist ein produktiver Tag.",
    "Guten Tag, Schritt für Schritt weiter.",
    "Guten Tag, du bist auf einem guten Weg.",
    "Guten Tag, alles läuft, wie es soll.",
    "Guten Tag, ein ruhiger, guter Tag.",
    "Guten Tag, heute zählt deine Erfahrung.",
    "Guten Tag, weiter so, das trägt.",
    "Guten Tag, du gibst heute den Ton an.",
    "Guten Tag, mittendrin und voll dabei.",
    "Guten Tag, der Tag hat noch Gutes für dich.",
    "Guten Tag, bleib dran, es läuft.",
    "Guten Tag, heute wird geliefert, wie immer.",
    "Guten Tag, der Tag kann sich sehen lassen.",
    "Guten Tag, du hältst alles zusammen.",
    "Guten Tag, gute Arbeit, wie immer.",
    "Guten Tag, der Rest des Tages wird gut.",
    "Guten Tag, voll im Fluss heute.",
    "Guten Tag, auf dich ist Verlass.",
  ],
  // ── Tag, eigene Schicht läuft ────────────────────────────────────
  "tag-laeuft": [
    "Guten Tag, Schicht läuft seit {zeit} Uhr.",
    "Guten Tag, du bist mittendrin, stark.",
    "Guten Tag, läuft bei dir, weiter so.",
    "Guten Tag, alles im Fluss bei dir.",
    "Guten Tag, seit {zeit} Uhr voll dabei.",
    "Guten Tag, deine Runde läuft rund.",
    "Guten Tag, gut im Einsatz, bleib dran.",
    "Guten Tag, der Tag trägt dich.",
    "Guten Tag, schon viel geschafft heute.",
    "Guten Tag, deine Schicht läuft nach Plan.",
    "Guten Tag, du hältst den Betrieb am Laufen.",
    "Guten Tag, mittendrin statt nur dabei.",
    "Guten Tag, weiter so, alles ruhig.",
    "Guten Tag, dein Einsatz läuft stark.",
    "Guten Tag, seit {zeit} Uhr auf Kurs.",
    "Guten Tag, du bist der ruhige Pol heute.",
    "Guten Tag, Schicht läuft, wie sie soll.",
    "Guten Tag, gut drin, gut dabei.",
    "Guten Tag, deine Arbeit zeigt Wirkung.",
    "Guten Tag, du bist voll auf Kurs.",
    "Guten Tag, läuft, läuft, läuft.",
    "Guten Tag, seit {zeit} Uhr geht es rund.",
    "Guten Tag, starke Arbeit von dir.",
    "Guten Tag, ein Einsatz, wie er sein soll.",
    "Guten Tag, bleib im Fluss, es läuft.",
    "Guten Tag, deine Schicht, dein Tempo.",
    "Guten Tag, alles unter Kontrolle bei dir.",
    "Guten Tag, stark, wie du durchziehst.",
    "Guten Tag, der Tag läuft für dich.",
    "Guten Tag, seit {zeit} Uhr im Einsatz, stark.",
    "Guten Tag, mittendrin im Geschehen.",
    "Guten Tag, weiter geht die gute Arbeit.",
    "Guten Tag, dein Einsatz zählt heute.",
    "Guten Tag, ruhig, sicher, auf Kurs.",
    "Guten Tag, du gibst heute den Takt vor.",
    "Guten Tag, schon viel bewegt heute.",
    "Guten Tag, deine Runde trägt den Tag.",
    "Guten Tag, voll dabei, voll auf Kurs.",
    "Guten Tag, es läuft, weil du läufst.",
    "Guten Tag, ein starker Einsatz bisher.",
  ],
  // ── Eigene Schicht pausiert ──────────────────────────────────────
  pause: [
    "{anrede}, Pause läuft, kurz durchatmen.",
    "{anrede}, Zeit für eine echte Pause.",
    "{anrede}, Pause: auftanken.",
    "{anrede}, genieß die Pause.",
    "{anrede}, kurz durchatmen, weiter.",
    "{anrede}, Pause ist auch gute Arbeit.",
    "{anrede}, durchatmen, läuft.",
    "{anrede}, eine Pause für neue Energie.",
    "{anrede}, ruh dich aus, es läuft gut.",
    "{anrede}, Pause, dann leichter.",
    "{anrede}, Zeit für Wasser.",
    "{anrede}, Beine lockern, dann weiter.",
    "{anrede}, deine Pause, deine Zeit.",
    "{anrede}, auftanken, gleich weiter.",
    "{anrede}, Pause mit gutem Gewissen.",
    "{anrede}, tief durchatmen, bitte.",
    "{anrede}, die Pause gehört dazu.",
    "{anrede}, verschnaufen, Kurs gut.",
    "{anrede}, Pause: Tag wartet.",
    "{anrede}, neue Kraft sammeln, es läuft.",
    "{anrede}, genieß die Ruhe.",
    "{anrede}, Pause ist Teil des Plans.",
    "{anrede}, gut getimt, deine Pause.",
    "{anrede}, runterfahren, auftanken.",
    "{anrede}, danach geht es leichter.",
  ],
  // ── Abend (18–23 Uhr), kein besonderer Zustand ───────────────────
  abend: [
    "Guten Abend, schön, dass du da bist.",
    "Guten Abend, der Tag klingt gut aus.",
    "Guten Abend, heute wurde viel geschafft.",
    "Guten Abend, ein guter Tag geht zu Ende.",
    "Guten Abend, Zeit, den Tag zu sortieren.",
    "Guten Abend, du hast heute geliefert.",
    "Guten Abend, der Abend gehört dir.",
    "Guten Abend, alles im Lot bei dir.",
    "Guten Abend, ein ruhiger Ausklang wartet.",
    "Guten Abend, gut gemacht heute.",
    "Guten Abend, der Tag war deiner.",
    "Guten Abend, bald ist Feierabend-Stimmung.",
    "Guten Abend, du kannst stolz sein heute.",
    "Guten Abend, alles ruhig, alles gut.",
    "Guten Abend, stark war der Tag heute.",
    "Guten Abend, Zeit für dich jetzt.",
    "Guten Abend, der Rest wird gut.",
    "Guten Abend, heute hast du was bewegt.",
    "Guten Abend, langsam ausklingen.",
    "Guten Abend, gute Arbeit, den ganzen Tag.",
    "Guten Abend, ein Tag, der sich gelohnt hat.",
    "Guten Abend, willkommen im Abend.",
    "Guten Abend, heute war ein guter Tag.",
    "Guten Abend, du hast den Tag gerockt.",
    "Guten Abend, Zeit, stolz zurückzublicken.",
    "Guten Abend, der Tag kann sich sehen lassen.",
    "Guten Abend, ein Abend zum Durchatmen.",
    "Guten Abend, du warst heute stark.",
    "Guten Abend, der Feierabend rückt näher.",
    "Guten Abend, gute Arbeit, wirklich.",
    "Guten Abend, heute lief es rund für dich.",
    "Guten Abend, Zeit, den Tag rund zu machen.",
    "Guten Abend, guter Tag, guter Abend.",
    "Guten Abend, du hast alles gegeben heute.",
    "Guten Abend, Ruhe kehrt ein, gut so.",
    "Guten Abend, der Tag endet, wie er soll.",
    "Guten Abend, morgen wartet ein neuer Tag.",
    "Guten Abend, du hast es gemacht.",
    "Guten Abend, entspann dich, verdient.",
    "Guten Abend, ein Lächeln zum Ausklang.",
  ],
  // ── Abend, eigene Schicht läuft ──────────────────────────────────
  "abend-laeuft": [
    "Guten Abend, läuft seit {zeit} Uhr.",
    "Guten Abend, du bist noch voll dabei, stark.",
    "Guten Abend, läuft bei dir, auch am Abend.",
    "Guten Abend, dein Einsatz trägt den Abend.",
    "Guten Abend, seit {zeit} Uhr auf Kurs.",
    "Guten Abend, mittendrin, ruhig.",
    "Guten Abend, alles im Fluss bei dir.",
    "Guten Abend, deine Runde läuft rund.",
    "Guten Abend, stark, wie du durchziehst.",
    "Guten Abend, der Abend läuft nach Plan.",
    "Guten Abend, du hältst den Laden.",
    "Guten Abend, gut im Einsatz, bleib dran.",
    "Guten Abend, seit {zeit} Uhr voll dabei.",
    "Guten Abend, deine Arbeit zählt.",
    "Guten Abend, alles unter Kontrolle bei dir.",
    "Guten Abend, weiter so, es läuft.",
    "Guten Abend, du gibst den Takt vor.",
    "Guten Abend, ein starker Einsatz bisher.",
    "Guten Abend, ruhig, sicher, auf Kurs.",
    "Guten Abend, deine Schicht, dein Tempo.",
    "Guten Abend, schon viel geschafft heute.",
    "Guten Abend, der Abend läuft für dich.",
    "Guten Abend, voll dabei, voll auf Kurs.",
    "Guten Abend, es läuft, weil du läufst.",
    "Guten Abend, gut drin, gut dabei.",
  ],
  // ── Nacht (23–5 Uhr) ─────────────────────────────────────────────
  nacht: [
    "Hallo, schön, dass du da bist, auch jetzt.",
    "Hallo, die Nacht ist ruhig, du auch.",
    "Hallo, Nachtschicht der besonderen Art.",
    "Hallo, auch nachts auf dich Verlass.",
    "Hallo, die Stadt schläft, du bist da.",
    "Hallo, ruhig läuft die Nacht.",
    "Hallo, du hältst die Stellung, stark.",
    "Hallo, nachts zeigt sich, wer zählt.",
    "Hallo, ein ruhiger Lauf durch die Nacht.",
    "Hallo, die Nacht gehört dir.",
    "Hallo, alles ruhig, alles gut.",
    "Hallo, du bist da, wenn es zählt.",
    "Hallo, ein starker Einsatz, diese Nacht.",
    "Hallo, der Morgen kommt, du bist bereit.",
    "Hallo, still und konzentriert, so läuft es.",
    "Hallo, deine Ruhe trägt die Nacht.",
    "Hallo, auch jetzt: alles im Griff.",
    "Hallo, die Nacht läuft nach Plan.",
    "Hallo, gut, dass jemand da ist: du.",
    "Hallo, ein ruhiger Dienst, ein guter Dienst.",
    "Hallo, du machst die Nacht zum Tag.",
    "Hallo, wach, ruhig, auf Kurs.",
    "Hallo, die Nacht ist halb so wild mit dir.",
    "Hallo, bald grüßt der Morgen.",
    "Hallo, stark, dass du da bist.",
  ],
  // ── Feierabend: eigene Schicht heute beendet ─────────────────────
  feierabend: [
    "{anrede}, Feierabend, alles getan.",
    "{anrede}, Schicht geschafft, stark.",
    "{anrede}, Feierabend, genieß ihn.",
    "{anrede}, heute geliefert, Feierabend.",
    "{anrede}, ein starker Tag ist vorbei.",
    "{anrede}, wohlverdienter Abend.",
    "{anrede}, alles erledigt, deine Zeit.",
    "{anrede}, gut gemacht, bis zum Ende.",
    "{anrede}, der Tag ist geschafft, stark.",
    "{anrede}, Feierabend: Füße hoch.",
    "{anrede}, heute warst du stark.",
    "{anrede}, vorbei, stolz erlaubt.",
    "{anrede}, alles im Kasten, Feierabend.",
    "{anrede}, es hat sich gelohnt.",
    "{anrede}, alles gegeben, jetzt Ruhe.",
    "{anrede}, der Rest ist deiner.",
    "{anrede}, starke Schicht, starkes Ende.",
    "{anrede}, heute lief es rund, dank dir.",
    "{anrede}, geschafft, und wie.",
    "{anrede}, Feierabend, Zeit für dich.",
    "{anrede}, der Tag endet gut dank dir.",
    "{anrede}, alles erledigt, alles ruhig.",
    "{anrede}, du kannst stolz sein heute.",
    "{anrede}, geschafft, Kopf frei.",
    "{anrede}, ein ruhiger Abend wartet.",
    "{anrede}, heute hast du was bewegt.",
    "{anrede}, gut gemacht heute.",
    "{anrede}, der Tag ist rund, dank dir.",
    "{anrede}, alles getan, was heute zählte.",
    "{anrede}, jetzt heißt es: durchatmen.",
    "{anrede}, starke Arbeit, Feierabend.",
    "{anrede}, voll da, stark heute.",
    "{anrede}, Feierabend, dein Abend.",
    "{anrede}, geschafft für heute.",
    "{anrede}, ein guter Tag geht zu Ende.",
  ],
  // ── Alle Aufgaben heute erledigt ─────────────────────────────────
  erledigt: [
    "{anrede}, alles erledigt, starker Tag.",
    "{anrede}, alles geschafft, stark.",
    "{anrede}, alles abgehakt, gut gemacht.",
    "{anrede}, nichts offen, alles erledigt.",
    "{anrede}, du hast alles geschafft.",
    "{anrede}, volle Runde, erledigt.",
    "{anrede}, alles getan, Rest ist Bonus.",
    "{anrede}, heute steht Null bei offen.",
    "{anrede}, alle Aufgaben durch, stark.",
    "{anrede}, erledigt, erledigt, alles.",
    "{anrede}, ein Tag ohne offene Enden.",
    "{anrede}, alles im Griff gehabt heute.",
    "{anrede}, alles geschafft, Zeit für dich.",
    "{anrede}, alles drin, alles erledigt.",
    "{anrede}, volle Punktzahl für heute.",
    "{anrede}, nichts liegen geblieben, stark.",
    "{anrede}, alle Bereiche sauber.",
    "{anrede}, du hast alles abgeräumt.",
    "{anrede}, Wort des Tages: erledigt.",
    "{anrede}, ein Tag wie im Buch.",
    "{anrede}, alles erledigt, Kopf frei.",
    "{anrede}, heute hast du alles bewegt.",
    "{anrede}, nichts offen, genieß es.",
    "{anrede}, du bist durch mit allem.",
    "{anrede}, alles erledigt, Tag gehört dir.",
    "{anrede}, stark: alles geschafft.",
    "{anrede}, alles dran, alles getan.",
    "{anrede}, alles erledigt, Ruhe.",
    "{anrede}, du hast alles gemeistert.",
    "{anrede}, alles erledigt, morgen Neues.",
  ],
  // ── Aufgaben-Fortschritt: x von y Bereichen geschafft ────────────
  fortschritt: [
    "{anrede}, {x} von {y} Bereichen geschafft.",
    "{anrede}, schon {x} von {y} erledigt.",
    "{anrede}, {x} von {y}, du bist auf Kurs.",
    "{anrede}, es läuft: {x} von {y} fertig.",
    "{anrede}, {x} von {y} geschafft, weiter so.",
    "{anrede}, gut unterwegs: {x} von {y}.",
    "{anrede}, {x} von {y}, Rest läuft auch.",
    "{anrede}, Fortschritt: {x} von {y}.",
    "{anrede}, {x} von {y} Bereichen, bleib dran.",
    "{anrede}, {x} von {y} erledigt, stark dabei.",
    "{anrede}, dein Tempo trägt: {x} von {y}.",
    "{anrede}, {x} von {y} Bereichen sind durch.",
    "{anrede}, weiter so, {x} von {y} stehen.",
    "{anrede}, {x} von {y}, alles im Plan.",
    "{anrede}, Stück für Stück: {x} von {y}.",
    "{anrede}, {x} von {y} geschafft, stark.",
    "{anrede}, du kommst voran: {x} von {y}.",
    "{anrede}, {x} von {y} erledigt, läuft.",
    "{anrede}, stark: {x} von {y} sind fertig.",
    "{anrede}, {x} von {y}, der Rest ist machbar.",
    "{anrede}, im Fluss: {x} von {y}.",
    "{anrede}, {x} von {y}, Kurs stimmt.",
    "{anrede}, schon {x} von {y}, weiter geht es.",
    "{anrede}, {x} von {y} erledigt, bleib dran.",
    "{anrede}, {x} von {y}, gute Arbeit.",
  ],
  // ── Admin: Team vollständig da ───────────────────────────────────
  "team-voll": [
    "{anrede}, alle da, alles im Plan.",
    "{anrede}, das ganze Team ist da, stark.",
    "{anrede}, alle an Bord, der Tag läuft.",
    "{anrede}, alle da, so macht es Spaß.",
    "{anrede}, dein Team ist komplett da.",
    "{anrede}, alle da, alles ruhig.",
    "{anrede}, alle da, in voller Stärke.",
    "{anrede}, alle im Einsatz, alles im Plan.",
    "{anrede}, volles Team, starker Tag.",
    "{anrede}, alle da, Überblick bei dir.",
    "{anrede}, Team vollständig, Tag auf Kurs.",
    "{anrede}, jeder am Platz, alles läuft.",
    "{anrede}, alle da, keine Lücken heute.",
    "{anrede}, dein Team trägt den Tag.",
    "{anrede}, volle Besetzung, volle Kraft.",
    "{anrede}, alle da, alles im Fluss.",
    "{anrede}, ein Team, ein Ziel, alle da.",
    "{anrede}, heute ist jeder dabei, stark.",
    "{anrede}, alle da, der Plan geht auf.",
    "{anrede}, komplett und startklar.",
    "{anrede}, alle dran, du im Überblick.",
    "{anrede}, alle da, ein guter Arbeitstag.",
    "{anrede}, Team ist da, Rest läuft.",
    "{anrede}, alle da, alles entspannt.",
    "{anrede}, volle Runde, starker Tag.",
    "{anrede}, jeder zählt, alle sind da.",
    "{anrede}, alle da, heute geht was.",
    "{anrede}, Team komplett, alles gut.",
    "{anrede}, alle da, durchatmen.",
    "{anrede}, volles Haus, guter Tag.",
  ],
  // ── Admin: Team teilweise im Einsatz (x von y) ───────────────────
  "team-teil": [
    "{anrede}, {x} von {y} sind im Einsatz.",
    "{anrede}, {x} von {y} sind schon da.",
    "{anrede}, läuft mit {x} von {y}.",
    "{anrede}, {x} von {y} da, alles im Plan.",
    "{anrede}, {x} von {y} dran, Rest folgt.",
    "{anrede}, {x} von {y} arbeiten schon, stark.",
    "{anrede}, der Tag startet mit {x} von {y}.",
    "{anrede}, {x} von {y} sind da, alles ruhig.",
    "{anrede}, {x} von {y} dran, Kurs stimmt.",
    "{anrede}, schon {x} von {y} an Bord.",
    "{anrede}, {x} von {y} tragen den Tag schon.",
    "{anrede}, es füllt sich: {x} von {y} da.",
    "{anrede}, {x} von {y} im Einsatz, gut so.",
    "{anrede}, {x} von {y} sind am Werk.",
    "{anrede}, Anfang: {x} von {y}.",
    "{anrede}, {x} von {y} da, der Plan läuft.",
    "{anrede}, {x} von {y} im Einsatz, weiter so.",
    "{anrede}, {x} von {y} mittendrin.",
    "{anrede}, {x} von {y}, alles unter Kontrolle.",
    "{anrede}, mit {x} von {y} läuft der Tag an.",
    "{anrede}, {x} von {y} da, Überblick bei dir.",
    "{anrede}, {x} von {y} im Einsatz, es läuft.",
    "{anrede}, {x} von {y} sind startklar.",
    "{anrede}, {x} von {y}, ein guter Anfang.",
    "{anrede}, {x} von {y} dran, alles geplant.",
  ],
  // ── Probleme, konstruktiv formuliert (krank / unbesetzt / offen) ──
  problem: [
    "{anrede}, Besserung an {name}.",
    "{anrede}, ihr packt es im Team.",
    "{anrede}, gute Besserung an {name}.",
    "{anrede}, {name} krank, Team da.",
    "{anrede}, {ort} offen.",
    "{anrede}, Hilfe für {ort}.",
    "{anrede}, {ort} in Arbeit.",
    "{anrede}, {ort} ohne Team.",
    "{anrede}, Team für {ort}.",
    "{anrede}, {ort} noch offen.",
    "{anrede}, {ort} offen, ruhig.",
    "{anrede}, {ort} kommt dran.",
    "{anrede}, {x} von gestern noch offen.",
    "{anrede}, {x} Aufgaben offen, in Ruhe.",
    "{anrede}, {x} offen, du packst das.",
    "{anrede}, paar Dinge offen, alles lösbar.",
    "{anrede}, heute improvisierst du stark.",
    "{anrede}, nicht alles besetzt, läuft.",
    "{anrede}, kleine Lücke, ihr schließt sie.",
    "{anrede}, {name} fehlt, Rest stark.",
    "{anrede}, Ersatz für {ort}.",
    "{anrede}, was offen blieb, läuft weiter.",
    "{anrede}, ein Punkt offen, halb so wild.",
    "{anrede}, {x} warten, Plan steht.",
    "{anrede}, ihr schafft das zusammen.",
  ],
  // ── Montagmorgen ─────────────────────────────────────────────────
  montag: [
    "Guten Morgen, frisch in die Woche.",
    "Guten Morgen, Montag, neue Chancen.",
    "Guten Morgen, die Woche startet mit dir.",
    "Guten Morgen, ein ruhiger Wochenstart.",
    "Guten Morgen, Montag, dein Tag.",
    "Guten Morgen, gut in die Woche gestartet.",
    "Guten Morgen, die Woche liegt offen vor dir.",
    "Guten Morgen, klarer Kopf, los.",
    "Guten Morgen, du setzt den Ton.",
    "Guten Morgen, Montag, wir packen das.",
    "Guten Morgen, starker Wochenstart.",
    "Guten Morgen, die Woche kann kommen.",
    "Guten Morgen, klein starten, groß werden.",
    "Guten Morgen, frisch, wach, Wochenstart.",
    "Guten Morgen, eine Woche, die sich lohnt.",
  ],
  // ── Wochenende in Sicht / Wochenend-Dienst (Fr ab 14, Sa, So) ────
  wochenende: [
    "{anrede}, das Wochenende ist in Sicht.",
    "{anrede}, fast geschafft, Wochenende.",
    "{anrede}, Wochenende nah, stark.",
    "{anrede}, du arbeitest, andere ruhen.",
    "{anrede}, Dienst am Wochenende.",
    "{anrede}, Wochenende, Einsatz.",
    "{anrede}, Wochenende ruft dich.",
    "{anrede}, Endspurt läuft, stark.",
    "{anrede}, Woche fast geschafft.",
    "{anrede}, du bist da, wenn es zählt.",
    "{anrede}, ein ruhiger Wochenend-Tag.",
    "{anrede}, die Woche klingt gut aus.",
    "{anrede}, fast Feierabend, fast frei.",
    "{anrede}, du rundest die Woche ab.",
    "{anrede}, Wochenende nah, gut.",
    "{anrede}, letzte Meter der Woche.",
    "{anrede}, gut, dass du da bist.",
    "{anrede}, dein Einsatz rundet ab.",
    "{anrede}, bald: Woche geschafft.",
    "{anrede}, gleich Wochenende, stark.",
  ],
};

/** Gesamtzahl der Sätze im Pool — Ansage: exakt 500. */
export const GREETING_POOL_SIZE = Object.values(GREETING_POOL).reduce(
  (sum, list) => sum + list.length,
  0,
);

/**
 * Zwei Zeilen, immer (Stefan, 16.12.2026): oben „Guten Tag Stefan,", darunter ein
 * Gedanke, der auf dem iPhone in EINE Zeile passt. Länger als 23 Zeichen, nur ein
 * Wort oder Telegramm-Stil („Pause: Tag wartet.") kommt nicht in die Auswahl.
 */
function fitsTwoLines(text: string): boolean {
  const i = text.indexOf(",");
  if (i < 0) return false;
  const rest = text.slice(i + 1).trim();
  return rest.length >= 8 && rest.length <= 23 && !/\p{L}: /u.test(rest) && !/(bereit|Kurs gut|auf Kurs|, Einsatz|nah, gut)\.$/u.test(rest);
}

/** Ab 17 Uhr ist Abend (Stefan, 16.12.2026: 16:07 Uhr „Guten Tag, Feierabend, dein Abend" passte nicht zusammen). */
export const EVENING = 17;
export type GreetingMoment = {
  /** Stunde in Berlin, 0 bis 23. */
  hour: number;
  /** 0 So … 6 Sa */
  weekday: number;
  /** Heute ist noch etwas offen: kein „alles erledigt". */
  open?: boolean;
  /** Heute gearbeitet. Ohne Schicht kein Lob für eine Schicht. */
  worked?: boolean;
};

/** Passt der Satz zu Uhrzeit, Wochentag und offenen Aufgaben? Gilt für alle Gruppen. */
export function fitsMoment(text: string, { hour, weekday, open, worked }: GreetingMoment): boolean {
  const t = text.slice(text.indexOf(",") + 1);
  const evening = hour >= EVENING || hour < 5;
  // Abend und Tagesende erst am Abend.
  if (!evening && /Abend|Feierabend|Füße hoch|Ausklang|ausklingen|Tag (ist|war|endet)|zu Ende|starkes Ende|zum Ende|Tag ohne|warst|jetzt Ruhe|für heute/u.test(t)) return false;
  // Tagesanfang nicht mehr am Nachmittag oder Abend.
  if (hour >= 11 && /Tag startet|Tag an\b|Anfang|Vormittag|Tag ab /u.test(t)) return false;
  if (hour >= 14 && /Nachmittag kommt|die Hälfte/u.test(t)) return false;
  if (evening && /Nachmittag|Rest des Tages|geht noch was|heute geht was|Tag läuft|Tag auf Kurs/u.test(t)) return false;
  if (hour >= 5 && /bald grüßt|der Morgen kommt/u.test(t)) return false;
  // Freitag ist das Wochenende nah, Samstag und Sonntag ist es da.
  const weekend = weekday === 0 || weekday === 6;
  if (weekend && /in Sicht|fast geschafft|Wochenende nah|gleich Wochenende|bald: Woche|letzte Meter|Endspurt|Wochenende ruft|fast frei/u.test(t)) return false;
  if (!weekend && /andere ruhen|am Wochenende|Wochenend-Tag|Wochenende, Einsatz/u.test(t)) return false;
  if (worked === false && /gemacht|warst|geschafft|geliefert|gerockt|war deiner|gelohnt|gute Arbeit|stolz|gegeben|bewegt|verdient|lief es|voll im Fluss/u.test(t)) return false;
  if (open && /alles (erledigt|getan|im Kasten|geschafft|abgehakt)|nichts offen/u.test(t)) return false;
  return true;
}

const PLACEHOLDER_KEYS = ["anrede", "zeit", "ort", "name", "x", "y"] as const;

/** Setzt die Platzhalter eines Satzes ein; null, wenn ein Wert fehlt. */
export function renderGreeting(template: string, fills: GreetingFills): string | null {
  let out = template;
  for (const key of PLACEHOLDER_KEYS) {
    const token = `{${key}}`;
    if (!out.includes(token)) continue;
    const value = fills[key];
    if (value === undefined || value === null || value === "") return null;
    out = out.split(token).join(String(value));
  }
  return out;
}

/** Kleine, stabile Hash-Funktion (FNV-1a) für die Auswahl. */
function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Zieht EINEN Satz aus der Gruppe zur Lage. `avoidText` ist die
 * zuletzt gezeigte Begrüßung desselben Nutzers — sie wird
 * ausgeschlossen, damit nie zweimal in Folge derselbe Satz steht.
 * Der Seed macht die Wahl je Nutzer/Tag/Lage stabil, durch das
 * wechselnde avoidText aber bei jedem Aufruf neu.
 */
export function pickGreeting(
  group: GreetingGroup,
  fills: GreetingFills,
  avoidText: string | null,
  seed: string,
  moment?: GreetingMoment,
): { text: string; index: number } {
  const pool = GREETING_POOL[group];
  const rendered = pool
    .map((template, index) => ({ index, text: renderGreeting(template, fills) }))
    // „1 von 4 sind" ist kein Deutsch.
    .filter((c) => !(fills.x === 1 && /\bsind\b|arbeiten|tragen/.test(c.text || "")))
    .filter((c): c is { index: number; text: string } => c.text !== null && (!moment || fitsMoment(c.text, moment)));
  const short = rendered.filter((c) => fitsTwoLines(c.text));
  const usable = short.length > 0 ? short : rendered.length > 0 ? rendered : [{ index: 0, text: `${fills.anrede}, schön, dass du da bist.` }];
  const fresh = usable.filter((c) => c.text !== avoidText);
  const list = fresh.length > 0 ? fresh : usable;
  const pick = list[hashSeed(`${seed}|${group}|${avoidText ?? ""}`) % list.length];
  return { text: pick.text, index: pick.index };
}
