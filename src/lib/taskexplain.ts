import type { Task } from "./types";

/**
 * Erklär-Text zu jeder Aufgabe (Stefan, 11.12.2026): Die App-KI
 * erzeugt zu JEDER Aufgabe einen Erklär-Block „So läuft diese
 * Aufgabe" — ehrlich NUR aus den echten Aufgaben-Daten formuliert
 * (Bereiche in Reihenfolge, Objekt, Zeitfenster, vorhandene Notiz),
 * nichts Erfundenes. Erzeugung über die KI-Schicht der App: Diese
 * regelbasierte Engine formuliert deterministisch aus den Daten;
 * sobald ein Firmen-Schlüssel (Anthropic) hinterlegt ist, kann
 * dieselbe Schnittstelle echte Modell-Texte liefern. Der Text wird
 * aus einem Daten-Hash abgeleitet — ändert sich die Aufgabe, ändert
 * sich der Hash und der Text wird neu erzeugt (Cache-Verhalten über
 * `hash` am Datensatz prüfbar).
 */
export type TaskExplain = {
  /** Kurze Fassung für die Karte (1 Satz). */
  short: string;
  /** Teilschritte in Reihenfolge (die Bereiche der Aufgabe). */
  steps: string[];
  /** Objekt-/Aufgaben-Hinweis aus der vorhandenen Notiz (falls gesetzt). */
  note?: string;
  /** Zeitfenster als lesbarer Satz (falls geplant). */
  when?: string;
  /** Daten-Hash: ändert sich mit jeder Aufgaben-Änderung. */
  hash: string;
};

function hashOf(task: Task): string {
  const raw = [
    task.title,
    task.siteName || "",
    task.date,
    task.dueTime || "",
    task.note || "",
    (task.areas || []).map((a) => `${a.label}:${a.icon}`).join("|"),
  ].join("~");
  let h = 0;
  for (let i = 0; i < raw.length; i++) h = (Math.imul(h, 31) + raw.charCodeAt(i)) | 0;
  return `x${(h >>> 0).toString(36)}`;
}

export function explainTask(task: Task, windowLabel?: string): TaskExplain {
  const areas = task.areas || [];
  const steps = areas.map((a) => a.label);
  const where = task.siteName ? ` bei ${task.siteName}` : "";
  const first = steps[0];
  const last = steps[steps.length - 1];
  let short: string;
  if (steps.length === 0) {
    short = `„${task.title}"${where} — einfach der Reihe nach abarbeiten und abhaken.`;
  } else if (steps.length === 1) {
    short = `Ein Bereich${where}: ${first}. Abhaken, wenn du fertig bist — Foto dazu, wenn etwas auffällt.`;
  } else {
    short = `${steps.length} Bereiche${where}: Start bei ${first}, zuletzt ${last}. Hake jeden Bereich ab, sobald er fertig ist.`;
  }
  return {
    short,
    steps,
    note: task.note?.trim() ? task.note.trim() : undefined,
    when: windowLabel,
    hash: hashOf(task),
  };
}
