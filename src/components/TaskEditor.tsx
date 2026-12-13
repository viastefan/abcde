"use client";

import { suggestTaskIcon, TASK_ICONS, TaskIcon, taskIconColor, taskIconTint } from "@/lib/taskicons";
import { DateInput } from "./TimeField";

export type TaskDraftArea = { label: string; icon: string };
export type TaskDraft = {
  title: string;
  forEmail: string;
  date: string;
  areas: TaskDraftArea[];
};

const inputCls =
  "w-full rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70";

/** Schnell-Auswahl typischer Bereiche (Reinigung) — ein Tipp genügt. */
const QUICK_AREAS = ["Klo", "Waschbecken", "Dusche", "Spiegel", "Fenster", "Küche", "Boden", "Müll", "Treppe", "Bett"];

/**
 * Aufgaben-Editor: Titel, Person, Tag und die Bereiche der Aufgabe.
 * Jeder Bereich trägt ein eigenes Icon (Vorschlag per Stichwort,
 * änderbar per Auswahl). Genutzt im Admin-Formular und in der
 * Composer-Vorschau — der Admin prüft/ändert, bevor gespeichert wird.
 */
export default function TaskEditor({
  draft,
  onChange,
  members,
}: {
  draft: TaskDraft;
  onChange: (draft: TaskDraft) => void;
  members: { name: string; email: string }[];
}) {
  function setArea(i: number, patch: Partial<TaskDraftArea>) {
    const areas = draft.areas.map((a, idx) => (idx === i ? { ...a, ...patch } : a));
    onChange({ ...draft, areas });
  }
  function addArea(label = "") {
    onChange({ ...draft, areas: [...draft.areas, { label, icon: label ? suggestTaskIcon(label) : "standard" }] });
  }
  function removeArea(i: number) {
    onChange({ ...draft, areas: draft.areas.filter((_, idx) => idx !== i) });
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        value={draft.title}
        onChange={(e) => onChange({ ...draft, title: e.target.value })}
        placeholder="Aufgabe, z. B. Bad putzen"
        className={inputCls}
        aria-label="Aufgabentitel"
      />
      <div className="grid grid-cols-2 gap-2">
        <select
          value={draft.forEmail}
          onChange={(e) => onChange({ ...draft, forEmail: e.target.value })}
          className={inputCls}
          aria-label="Für wen?"
        >
          {members.map((m) => (
            <option key={m.email} value={m.email}>
              {m.name}
            </option>
          ))}
        </select>
        <DateInput
          
          value={draft.date}
          onChange={(e) => onChange({ ...draft, date: e.target.value })}
          className={inputCls}
          aria-label="Tag"
        />
      </div>

      <p className="mt-2 text-sm font-semibold tracking-tight">Bereiche</p>
      <ul className="flex flex-col gap-2">
        {draft.areas.map((area, i) => (
          <li key={i} className="flex items-center gap-2">
            {/* Icon-Kreis antippen = Icon-Auswahl (natives Auswahlmenü) */}
            <span
              className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
              style={{ backgroundColor: taskIconTint(area.icon), color: taskIconColor(area.icon) }}
            >
              <TaskIcon icon={area.icon} size={21} />
              <select
                value={area.icon}
                onChange={(e) => setArea(i, { icon: e.target.value })}
                className="absolute inset-0 cursor-pointer opacity-0"
                aria-label={`Icon für Bereich ${i + 1} wählen`}
              >
                {TASK_ICONS.map((def) => (
                  <option key={def.key} value={def.key}>
                    {def.label}
                  </option>
                ))}
              </select>
            </span>
            <input
              value={area.label}
              onChange={(e) => {
                const label = e.target.value;
                setArea(i, { label, icon: suggestTaskIcon(label) });
              }}
              placeholder="Bereich, z. B. Klo"
              className="min-w-0 flex-1 rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70"
              aria-label={`Bereich ${i + 1}`}
            />
            <button
              onClick={() => removeArea(i)}
              aria-label={`Bereich ${i + 1} entfernen`}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-faint transition hover:bg-fill hover:text-danger"
            >
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
                <path d="M5 5l14 14M19 5L5 19" />
              </svg>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-1.5">
        {QUICK_AREAS.filter((q) => !draft.areas.some((a) => a.label.toLowerCase() === q.toLowerCase())).map((q) => (
          <button
            key={q}
            onClick={() => addArea(q)}
            className="rounded-full bg-white px-3.5 py-2 text-[14px] font-medium ring-1 ring-line transition hover:bg-fill"
          >
            + {q}
          </button>
        ))}
        <button
          onClick={() => addArea("")}
          className="rounded-full bg-white px-3.5 py-2 text-[14px] font-semibold ring-1 ring-line transition hover:bg-fill"
        >
          + Bereich
        </button>
      </div>
    </div>
  );
}
