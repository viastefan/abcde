import type { Shift, Task } from "./types";

/**
 * Daten-Normalisierung an der Lese-Grenze (Bugfix 11.12.2026):
 * Ältere Datensätze (vor den Umbauten) haben die neueren Array-Felder
 * nicht — `breaks`/`story` an Schichten, `areas` an Aufgaben. Unge-
 * schützte `.map`/`.reduce`-Zugriffe ließen damit API-Endpunkte mit
 * 500 und das Dashboard mit einer Fehlermeldung abstürzen. Hier wird
 * jeder gelesene Datensatz auf die aktuelle Form gehoben; gespeichert
 * wird weiterhin nur bei echten Schreibvorgängen.
 */
export function normalizeShift<T extends Shift>(s: T): T {
  if (!s || typeof s !== "object") return s;
  return {
    ...s,
    breaks: Array.isArray(s.breaks) ? s.breaks : [],
    story: Array.isArray(s.story) ? s.story : [],
  };
}

export function normalizeTask<T extends Task>(t: T): T {
  if (!t || typeof t !== "object") return t;
  return {
    ...t,
    areas: Array.isArray(t.areas) ? t.areas : [],
  };
}
