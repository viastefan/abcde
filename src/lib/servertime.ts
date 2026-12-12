/**
 * Server-Zeit-Abgleich (Timer-Logik, Stefan, 12.12.2026, 19:26 Uhr):
 * Die Schicht-Zeitstempel (Start/Pause/Stopp) setzt der SERVER —
 * sie sind die Wahrheit. Die Timer im Client rechnen die vergangene
 * Zeit aus diesen Zeitstempeln, brauchen dafür aber eine „Jetzt"-
 * Zeit in derselben Uhr. Die rohe Geräte-Uhr (Date.now) kann um
 * Minuten danebenliegen (falsch gestellt, Drift) — der Timer zeigte
 * dann eine falsche Dauer, obwohl der Datensatz stimmt.
 *
 * Darum merkt sich die App bei jedem Schicht-Abruf den Versatz
 * zwischen Server-Uhr (Date-Header der Antwort) und Geräte-Uhr und
 * rechnet ab dann mit `serverNow()`. Der Date-Header hat Sekunden-
 * Auflösung — der Restfehler liegt unter einer Sekunde und ist damit
 * immer kleiner als jede Geräte-Abweichung, die er ersetzt. Ohne
 * Sync (noch kein Abruf) gilt die Geräte-Uhr.
 */

let offsetMs = 0;
let synced = false;

/** Versatz aus einer Antwort mit Date-Header neu bestimmen. */
export function noteServerTime(serverMs: number, clientStartMs: number, clientEndMs: number): void {
  if (!Number.isFinite(serverMs) || serverMs <= 0) return;
  // Mittelpunkt des Abrufs als bester Schätzwert für „als der Server
  // diese Zeit schickte, war es hier so spät".
  const mid = (clientStartMs + clientEndMs) / 2;
  offsetMs = Math.round(serverMs - mid);
  synced = true;
}

/** Aktuelle Zeit auf der Server-Uhr (ms seit Epoch). */
export function serverNow(): number {
  return Date.now() + offsetMs;
}

/** Ob schon mindestens ein Abgleich stattgefunden hat. */
export function hasServerSync(): boolean {
  return synced;
}
