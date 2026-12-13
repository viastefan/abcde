"use client";

/**
 * Kurz nach dem Grund fragen, bevor jemand geht (Free-Wechsel und
 * Kündigen, 14.12.2026). Freiwillig: ohne Auswahl geht es genauso.
 * Die Gründe müssen mit lib/churn.ts übereinstimmen (Server prüft).
 */
export const CHURN_CHOICES = [
  { id: "preis", label: "Zu teuer" },
  { id: "funktion", label: "Mir fehlt etwas" },
  { id: "kompliziert", label: "Zu kompliziert fürs Team" },
  { id: "wenig", label: "Wir nutzen es zu wenig" },
  { id: "anderes-tool", label: "Wir nehmen ein anderes Programm" },
  { id: "pause", label: "Nur eine Pause" },
  { id: "sonst", label: "Etwas anderes" },
];

export type ChurnValue = { reason: string; note: string };

const NOTE_HINT: Record<string, string> = {
  preis: "Was wäre ein fairer Preis für euch?",
  funktion: "Was fehlt dir? Wir lesen jede Antwort.",
  kompliziert: "Wo hakt es im Alltag?",
  "anderes-tool": "Welches Programm, und warum?",
  sonst: "Ein Satz reicht.",
};

export default function ChurnAsk({ value, onChange }: { value: ChurnValue; onChange: (v: ChurnValue) => void }) {
  return (
    <div className="churn">
      <p className="churn-q">Darf ich fragen, warum?</p>
      <p className="churn-sub">Freiwillig. Es hilft uns, Schifta besser zu machen.</p>
      <div className="churn-chips" role="radiogroup" aria-label="Grund">
        {CHURN_CHOICES.map((c) => {
          const on = value.reason === c.id;
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange({ ...value, reason: on ? "" : c.id })}
              className={`churn-chip ${on ? "is-on" : ""}`}
            >
              {c.label}
            </button>
          );
        })}
      </div>
      {value.reason && (
        <textarea
          value={value.note}
          onChange={(e) => onChange({ ...value, note: e.target.value.slice(0, 400) })}
          rows={2}
          placeholder={NOTE_HINT[value.reason] || "Möchtest du noch etwas sagen? (freiwillig)"}
          className="churn-note"
        />
      )}
    </div>
  );
}
