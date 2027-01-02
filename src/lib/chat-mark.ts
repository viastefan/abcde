/**
 * Kleine Marke an einer Chat-Nachricht (Stefan, 02.01.2027: „Terminänderung klein markiert mit Hinweis").
 * Feste Regeln, kein Sprachmodell: die Nachricht muss von einem Einsatz reden (Schicht, Termin, Uhrzeit, Tag) UND von einer
 * Änderung (verschoben, fällt aus, statt, früher, später …). Die Marke ändert nichts am Plan, sie macht nur aufmerksam:
 * wer so etwas liest, schaut in den Plan. Lieber einmal zu wenig markiert als bei jedem „bis morgen".
 */

/** Worum es geht: ein Einsatz, ein Tag oder eine Uhrzeit. */
const WHEN = [
  /\b(schicht|einsatz|eins[aä]tze|termin|dienst|dienstplan|plan|tour|reinigung|objekt)\w*/i,
  /\b(heute|morgen|übermorgen|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|wochenende|nächste woche)\b/i,
  /\b\d{1,2}([:.]\d{2})?\s*uhr\b/i,
  /\b\d{1,2}:\d{2}\b/,
  /\b\d{1,2}\.\d{1,2}\.(\d{2,4})?/,
  // Englisch, Polnisch, Russisch: die Wörter, die im Team-Chat dafür fallen.
  /\b(shift|appointment|schedule|today|tomorrow|zmiana|termin|grafik|dzi[sś]|jutro)\b/i,
  /(смен|график|сегодня|завтра)/i,
];

/** Dass sich etwas ändert. */
const CHANGE = [
  /\b(verschoben|verschiebt|verschieben|verlegt|verlegen|umgeplant|umplanen|getauscht|tauschen)\b/i,
  /\b(fällt\s+(heute\s+|morgen\s+)?aus|ausfallen|ausgefallen|abgesagt|absagen|gestrichen|entfällt)\b/i,
  /\b(statt|anstatt)\s+(um\s+)?\d{1,2}/i,
  /\b(schon|erst)\s+(um|ab)\s+\d{1,2}/i,
  /\b(eine?\s+)?(halbe\s+)?(stunde|\d+\s*(min|minuten|stunden|std))\s+(früher|später|eher)\b/i,
  /\b(früher|später|eher)\s+(anfangen|beginnen|starten|kommen|da sein|los)\b/i,
  /\b(geändert|ändert sich|änderung|neue[rn]?\s+(zeit|uhrzeit|termin|beginn|plan))\b/i,
  /\b(nicht\s+(um|am)\s+\S+\s*,?\s*sondern)\b/i,
  /\b(moved|rescheduled|cancel(l)?ed|postponed|instead of|przesuni[eę]t|odwołan|zmienion|zamiast)\w*/i,
  /(перенес|отмен|измен|вместо)/i,
];

/** Fragen und reine Ankündigungen („bis morgen", „bin um 8 da") zählen nicht. */
export function planChangeIn(text: string | undefined | null): boolean {
  const t = (text || "").replace(/\s+/g, " ").trim();
  if (t.length < 8 || t.length > 2000) return false;
  return WHEN.some((r) => r.test(t)) && CHANGE.some((r) => r.test(t));
}

/** Die Marke für eine Nachricht, oder nichts. */
export const markOf = (text: string | undefined | null): "termin" | undefined => (planChangeIn(text) ? "termin" : undefined);

/** So lange lässt sich die eigene Nachricht ändern bzw. zurückziehen. */
export const EDIT_MS = 15 * 60_000;
export const RETRACT_MS = 24 * 3_600_000;
