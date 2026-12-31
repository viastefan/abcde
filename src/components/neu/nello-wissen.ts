import { einstieg, euro, proKopf } from "@/lib/tarif";

/**
 * Was Nello im Website-Chat beantworten kann (Entwurf /neu, 30.12.2026). Dieselben Fragen und Antworten wie auf /neu/faq, eine Quelle für beide.
 * Kein Sprachmodell: Nello sucht die passende Antwort über Stichworte. Findet er nichts, sagt er das und gibt an den Support weiter.
 */
export function faqNeu(): [frage: string, antwort: string, stichworte: string[]][] {
  const plus = euro(proKopf("team") ?? 0), ultra = euro(proKopf("ultra") ?? 0);
  return [
    ["Was kostet Stundello?", `Der Start ist kostenlos. Plus kostet ${plus} je Mitarbeiter im Monat, mindestens ${euro(einstieg("team"))} je Firma. Ultra kostet ${ultra}, mindestens ${euro(einstieg("ultra"))}. Alle Preise netto.`, ["kost", "preis", "teuer", "euro", "tarif", "plus", "ultra", "gratis", "bezahl", "abo"]],
    ["Wer zählt als Mitarbeiter?", "Jeder Mitarbeiter mit Zugang. Inhaber, Disposition und eingeladene Kunden zählen nie mit.", ["mitarbeiter", "zählt", "zaehlt", "person", "inhaber", "disposition", "kopf"]],
    ["Muss ich erst eine Demo buchen?", "Nein. Du registrierst dich, legst deine Firma an und dein erster Einsatz läuft, ganz ohne Verkaufsgespräch.", ["demo", "testen", "ausprobier", "registrier", "anfang", "start", "loslegen", "verkauf"]],
    ["Wie installiere ich die App?", "Du öffnest Stundello im Browser und legst sie auf den Startbildschirm. Die Versionen für App Store und Google Play sind in Vorbereitung.", ["install", "app", "iphone", "android", "handy", "store", "download", "herunterlad"]],
    ["Wird mein Standort dauerhaft überwacht?", "Nein, im Hintergrund läuft keine Ortung. Erfasst wird der Standort nur in einzelnen Momenten: bei Start, Pause und Ende, bei Fotos und Notizen und im Rundgang.", ["standort", "gps", "überwach", "ueberwach", "ortung", "track"]],
    ["Wo liegen meine Daten?", "Deine Daten und Dateien liegen in Frankfurt am Main. Einzelne Dienstleister sitzen in den USA. Welche das sind, steht auf der Seite „Wo deine Daten liegen“.", ["daten", "dsgvo", "server", "datenschutz", "gespeichert", "frankfurt", "sicher"]],
    ["Ich nutze schon ein anderes Tool. Wie wechsle ich?", "Im Wechsel-Check schickst du uns deinen heutigen Plan, wir zeigen dir, wie er in Stundello aussieht, und richten die ersten Objekte mit dir ein. Kostenlos.", ["wechsel", "umzug", "anderes tool", "excel", "bisher", "umstieg", "import"]],
  ];
}

/** Beste Antwort zu einer freien Frage, oder null, wenn kein Stichwort passt. */
export function nelloAntwort(frage: string): string | null {
  const f = frage.toLowerCase();
  let best: string | null = null, punkte = 0;
  for (const [, antwort, worte] of faqNeu()) {
    const p = worte.filter((w) => f.includes(w)).length;
    if (p > punkte) { punkte = p; best = antwort; }
  }
  return best;
}
