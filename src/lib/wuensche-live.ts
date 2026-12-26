/**
 * Fertig gebaute Wünsche. Wer einen Wunsch baut, trägt hier seine Nummer ein (steht in der Wunschliste unter /wunschliste).
 * Nach dem Deploy stellt der Hintergrund-Lauf den Wunsch von selbst auf „Live" und benachrichtigt die Person.
 * `was`: ein kurzer Satz, was es jetzt gibt und wo. Nie Namen von Kunden eintragen.
 */
export const WUENSCHE_LIVE: { nr: string; was: string }[] = [];
