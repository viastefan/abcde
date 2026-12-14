"use client";

import { useRef, useState } from "react";
import { taskProgress, type Task } from "@/lib/types";
import { QUICK_TASK_EVENT } from "./QuickTask";
import TaskCheckRow, { taskMeta } from "./TaskCheckRow";
import { useTaskChecks } from "@/lib/taskcheck";
import { useT } from "@/lib/i18n/client";

/**
 * Aufgaben im Dashboard (14.12.2026): bis zu fünf offene sichtbar, der Rest
 * über Mehr anzeigen (Stefan, 14:13 Uhr), Überfällige zuerst, jede direkt abhakbar. Was hier gerade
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
  const { t: tr, locale } = useT();
  const overlay = useTaskChecks();
  const kept = useRef(new Set<string>());
  const [more, setMore] = useState(false);
  const LIMIT = 5;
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
  let hidden = 0;
  for (const t of next) {
    if (isOpen(t)) {
      if (!more && openN >= LIMIT) { hidden++; continue; }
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
        ? tr("tasks.allDoneOverdue", { n: overdueN })
        : tr("tasks.allDone")
      : tr("tasks.openToday", { open: openToday, total: todays.length })
    : overdueN
      ? tr("tasks.nothingTodayOverdue", { n: overdueN })
      : shown.length
        ? tr("tasks.nothingTodayNext")
        : tr("tasks.none");

  return (
    <section className={`tb ${className}`} aria-label={tr("section.tasks")}>
      <div className="flex items-center gap-4">
        <span className="tb-ring" style={{ ["--p" as string]: `${pct}%` }} aria-hidden>
          <span>{todays.length ? `${doneN}/${todays.length}` : "0"}</span>
        </span>
        <div className="min-w-0 flex-1">
          {/* Eine Zeile fett + grau statt Unterzeile (Regel 13.12.2026). */}
          <h2 className="text-[19px] font-extrabold leading-[1.25] tracking-[-0.02em]">
            {siteFilter ? tr("tasks.titleIn", { site: siteFilter }) : tr("section.tasks")}.{" "}
            <span className="font-semibold text-soft">{headline}</span>
          </h2>
        </div>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent(QUICK_TASK_EVENT, { detail: { siteName: siteFilter || undefined } }))}
          aria-label={tr("plus.task")}
          className="tb-new"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      </div>

      {shown.length > 0 && (
        <ul className="mt-3 flex flex-col">
          {shown.map((t) => (
            <li key={t.id}>
              <TaskCheckRow task={t} meta={taskMeta(t, today, { isLead, myEmail, members, t: tr, locale })} onOpen={() => onOpen(t)} />
            </li>
          ))}
        </ul>
      )}
      {(hidden > 0 || more) && (
        <button type="button" onClick={() => setMore((v) => !v)} className="tb-more" aria-expanded={more}>
          {more ? tr("tasks.less") : `${tr("tasks.more")} (${hidden})`}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ transform: more ? "rotate(180deg)" : undefined, transition: "transform .3s cubic-bezier(.32,.72,0,1)" }}><path d="M6 9l6 6 6-6" /></svg>
        </button>
      )}
      <button type="button" onClick={onAll} className="tb-all">
        {tr("tasks.all")}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
      </button>
    </section>
  );
}
