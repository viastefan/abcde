"use client";

import { useState, type ReactNode } from "react";
import { taskProgress, type Task } from "@/lib/types";
import { checkTask } from "@/lib/taskcheck";

/**
 * Aufgabe als Abhak-Zeile (14.12.2026): links ein Kreis zum Abhaken
 * (Trefferfläche 44 px), daneben der Titel fett und EINE kurze
 * Meta-Zeile aus echten Daten. Erledigt wird die Zeile ruhiger, nie
 * durchgestrichen. Der Rest der Zeile öffnet die Aufgabe (onOpen).
 */
export default function TaskCheckRow({
  task,
  meta,
  onOpen,
  open,
  trailing,
}: {
  task: Task;
  meta: string;
  onOpen: () => void;
  /** Für aufklappende Zeilen: aria-expanded. */
  open?: boolean;
  trailing?: ReactNode;
}) {
  const p = taskProgress(task);
  const [note, setNote] = useState("");
  const [pop, setPop] = useState(0);
  const canCheck = p.total > 0;

  async function toggle() {
    if (!canCheck) return;
    const next = !p.complete;
    if (next) setPop((n) => n + 1);
    setNote("");
    const r = await checkTask(task, next);
    if (r === "queued") setNote("Ohne Netz gespeichert, geht raus, sobald du online bist.");
    if (r === "error") setNote("Hat nicht geklappt. Bitte gleich nochmal.");
  }

  return (
    <div className={`tcr ${p.complete ? "is-done" : ""}`}>
      <button
        type="button"
        onClick={toggle}
        disabled={!canCheck}
        role="checkbox"
        aria-checked={p.complete}
        aria-label={`${task.title} ${p.complete ? "wieder öffnen" : "abhaken"}`}
        className="tcr-hit"
      >
        <span key={pop} className={`tcr-box ${p.complete ? "is-on" : ""}`} aria-hidden>
          {p.complete && (
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12.5l4.5 4.5L19 7.5" className="animate-checkdraw" />
            </svg>
          )}
        </span>
      </button>
      <button type="button" onClick={onOpen} aria-expanded={open} className="tcr-body">
        <span className="min-w-0 flex-1">
          <span className="tcr-title">{task.title}</span>
          {(note || meta) && <span className={`tcr-meta ${note ? "is-note" : ""}`}>{note || meta}</span>}
        </span>
        {trailing}
      </button>
    </div>
  );
}

const first = (name: string) => name.trim().split(/\s+/)[0] || name;

function dayWord(date: string, today: string): string {
  const n = Math.round((new Date(`${date}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86400000);
  if (n === 0) return "Heute";
  if (n === 1) return "Morgen";
  if (n === -1) return "Gestern";
  return new Date(`${date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}

/** Eine Meta-Zeile aus echten Daten: Objekt, wer, wann, Bereiche. */
export function taskMeta(
  t: Task,
  today: string,
  opts: { isLead?: boolean; myEmail?: string; members?: { name: string; email: string }[] } = {},
): string {
  const p = taskProgress(t);
  const who = (() => {
    if (!opts.isLead) return "";
    if (opts.myEmail && t.forEmail.toLowerCase() === opts.myEmail.toLowerCase()) return "Du";
    const m = opts.members?.find((x) => x.email.toLowerCase() === t.forEmail.toLowerCase());
    return first(m?.name || t.forEmail.split("@")[0]);
  })();
  const when =
    t.date < today && !p.complete
      ? `Überfällig seit ${dayWord(t.date, today)}`
      : t.date !== today
        ? `${dayWord(t.date, today)}${t.dueTime ? ` bis ${t.dueTime}` : ""}`
        : t.dueTime
          ? `bis ${t.dueTime}`
          : "";
  const areas = p.total > 1 && !p.complete ? `${p.done} von ${p.total} Bereichen` : p.complete ? "Erledigt" : "";
  return [when, t.siteName && t.siteName !== t.title ? t.siteName : "", who, areas].filter(Boolean).join(", ");
}

export function isOverdue(t: Task, today: string): boolean {
  return t.date < today && !taskProgress(t).complete;
}
