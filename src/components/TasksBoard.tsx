"use client";

import { useRef } from "react";
import { taskProgress, type Task } from "@/lib/types";
import { QUICK_TASK_EVENT } from "./QuickTask";
import TaskCheckRow, { taskMeta } from "./TaskCheckRow";
import { useTaskChecks } from "@/lib/taskcheck";

/**
 * Aufgaben im Dashboard (14.12.2026): NICHT alle, nur die nächsten drei
 * offenen, Überfällige zuerst, jede direkt abhakbar. Was hier gerade
 * abgehakt wurde, bleibt ruhig stehen, bis man die Seite verlässt (zum
 * Zurücknehmen). Dieselbe Quelle wie die Aufgaben-Seite (lib/taskcheck).
 */
export default function TasksBoard({
  tasks,
  today,
  siteFilter,
  isLead,
  myEmail,
  members,
  onOpen,
  onAll,
  className = "",
}: {
  tasks: Task[];
  today: string;
  siteFilter: string;
  isLead: boolean;
  myEmail: string;
  members: { name: string; email: string }[];
  onOpen: (t: Task) => void;
  onAll: () => void;
  className?: string;
}) {
  const overlay = useTaskChecks();
  const kept = useRef(new Set<string>());
  const atSite = (t: Task) => !siteFilter || t.siteName === siteFilter || t.title === siteFilter;
  const scoped = tasks.filter(atSite).map(overlay);
  const todays = scoped.filter((t) => t.date === today);
  const doneN = todays.filter((t) => taskProgress(t).complete).length;
  const pct = todays.length ? Math.round((doneN / todays.length) * 100) : 0;
  const isOpen = (t: Task) => !taskProgress(t).complete && t.areas.length > 0;
  const rank = (t: Task) => (t.date < today ? 0 : t.date === today ? 1 : 2);
  const next = scoped
    .filter((t) => isOpen(t) || kept.current.has(t.id))
    .sort((x, y) => rank(x) - rank(y) || x.date.localeCompare(y.date) || (x.dueTime || "99").localeCompare(y.dueTime || "99"));
  // Drei offene; hier Abgehaktes bleibt an seinem Platz stehen.
  const shown: Task[] = [];
  let openN = 0;
  for (const t of next) {
    if (isOpen(t)) {
      if (openN >= 3) continue;
      openN++;
      kept.current.add(t.id);
    }
    shown.push(t);
  }
  const overdueN = scoped.filter((t) => t.date < today && isOpen(t)).length;
  const openToday = todays.length - doneN;

  const headline = todays.length
    ? openToday === 0
      ? overdueN
        ? `Heute ist alles erledigt. ${overdueN} überfällig.`
        : "Heute ist alles erledigt."
      : `${openToday} von ${todays.length} heute noch offen.`
    : overdueN
      ? `Heute steht nichts an. ${overdueN} überfällig.`
      : shown.length
        ? "Heute steht nichts an. Das kommt als Nächstes."
        : "Gerade keine Aufgaben.";

  return (
    <section className={`tb ${className}`} aria-label="Aufgaben">
      <div className="flex items-center gap-4">
        <span className="tb-ring" style={{ ["--p" as string]: `${pct}%` }} aria-hidden>
          <span>{todays.length ? `${doneN}/${todays.length}` : "0"}</span>
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-section font-bold">Aufgaben{siteFilter ? ` in ${siteFilter}` : ""}</h2>
          <p className="mt-0.5 text-[15px] font-semibold text-soft">{headline}</p>
        </div>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent(QUICK_TASK_EVENT, { detail: { siteName: siteFilter || undefined } }))}
          aria-label="Neue Aufgabe"
          className="tb-new"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      </div>

      {shown.length > 0 && (
        <ul className="mt-3 flex flex-col">
          {shown.map((t) => (
            <li key={t.id}>
              <TaskCheckRow task={t} meta={taskMeta(t, today, { isLead, myEmail, members })} onOpen={() => onOpen(t)} />
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={onAll} className="tb-all">
        Alle Aufgaben
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
      </button>
    </section>
  );
}
