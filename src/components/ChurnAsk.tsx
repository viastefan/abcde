"use client";

import { useT } from "@/lib/i18n/client";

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

const NOTE_KEYS = new Set(["preis", "funktion", "kompliziert", "anderes-tool", "sonst"]);

export default function ChurnAsk({ value, onChange }: { value: ChurnValue; onChange: (v: ChurnValue) => void }) {
  const { t } = useT();
  return (
    <div className="churn">
      <p className="churn-q">{t("churn.q")}</p>
      <p className="churn-sub">{t("churn.sub")}</p>
      <div className="churn-chips" role="radiogroup" aria-label={t("churn.reason")}>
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
              {t(`churn.r.${c.id}`)}
            </button>
          );
        })}
      </div>
      {value.reason && (
        <textarea
          value={value.note}
          onChange={(e) => onChange({ ...value, note: e.target.value.slice(0, 400) })}
          rows={2}
          placeholder={NOTE_KEYS.has(value.reason) ? t(`churn.hint.${value.reason}`) : t("churn.hint.default")}
          className="churn-note"
        />
      )}
    </div>
  );
}
