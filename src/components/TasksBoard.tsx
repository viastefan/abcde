"use client";

import { useRef, useState } from "react";
import { taskProgress, type Task } from "@/lib/types";
import { QUICK_TASK_EVENT } from "./QuickTask";
import { RoomsToday } from "./RoomsPanel";
import TaskCheckRow, { taskMeta } from "./TaskCheckRow";
import { useTaskChecks } from "@/lib/taskcheck";
import { useT } from "@/lib/i18n/client";

/**
 * Aufgaben auf „Heute" wie in der App (Stefan, 15.12.2026, TasksCard in
 * HomeView.swift): große Überschrift ohne Karte, offene Aufgaben zum direkten
 * Abhaken, darunter „Heute erledigt" mit allem, was heute fertig wurde. Ein
 * Haken lässt die Aufgabe sichtbar dorthin wandern, ein Tipp holt sie zurück.
 * Dieselbe Quelle wie die Aufgaben-Seite (lib/taskcheck).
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
  const open0 = useRef<Set<string> | null>(null);
  const [more, setMore] = useState(false);
  const [moreDone, setMoreDone] = useState(false);
  const LIMIT = 5;
  const LIMIT_DONE = 4;
  const atSite = (t: Task) => !siteFilter || t.siteName === siteFilter || t.title === siteFilter;
  const all = tasks.map(overlay);
  const scoped = all.filter(atSite);
  const todays = scoped.filter((t) => t.date === today);
  const isOpen = (t: Task) => !taskProgress(t).complete && t.areas.length > 0;
  const rank = (t: Task) => (t.date < today ? 0 : t.date === today ? 1 : 2);
  const order = (x: Task, y: Task) => rank(x) - rank(y) || x.date.localeCompare(y.date) || (x.dueTime || "99").localeCompare(y.dueTime || "99");
  const open = scoped.filter(isOpen).sort(order);
  const berlin = (iso?: string) => (iso ? new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(iso)) : "");
  const finished = scoped.filter((t) => taskProgress(t).complete && (t.date === today || berlin(t.completedAt) === today));
  // Was beim Öffnen der Seite noch offen war und jetzt fertig ist, kommt mit Bewegung dazu.
  if (!open0.current && tasks.length) open0.current = new Set(open.map((t) => t.id));
  const fresh = (t: Task) => Boolean(open0.current?.has(t.id));
  finished.sort((x, y) => Number(fresh(y)) - Number(fresh(x)) || order(x, y));

  const doneN = todays.filter((t) => taskProgress(t).complete).length;
  const overdueN = open.filter((t) => t.date < today).length;
  const openToday = todays.length - doneN;
  const allOpen = all.filter(isOpen).length;

  const headline = todays.length
    ? openToday === 0
      ? overdueN
        ? tr("tasks.allDoneOverdue", { n: overdueN })
        : tr("tasks.allDone")
      : tr("tasks.nOpenToday", { open: openToday, total: todays.length })
    : overdueN
      ? tr("tasks.nothingTodayOverdue", { n: overdueN })
      : open.length
        ? tr("tasks.nothingTodayNext")
        : tr("tasks.none");

  const row = (t: Task) => {
    const p = taskProgress(t);
    return (
      <li key={t.id} className={p.complete && fresh(t) ? "is-fresh" : undefined}>
        <TaskCheckRow
          task={t}
          meta={taskMeta(t, today, { isLead, myEmail, members, t: tr, locale, noAreas: true, hideSite: Boolean(siteFilter) })}
          onOpen={() => onOpen(t)}
          trailing={p.total > 1 ? <span className={`tb2-n ${p.complete ? "is-on" : ""}`}>{p.done}/{p.total}</span> : undefined}
        />
      </li>
    );
  };
  const chevron = (up: boolean) => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ transform: up ? "rotate(180deg)" : undefined, transition: "transform .3s cubic-bezier(.32,.72,0,1)" }}><path d="M6 9l6 6 6-6" /></svg>
  );

  return (
    <section className={`tb2 ${className}`} aria-label={tr("section.tasks")}>
      <header className="tb2-head">
        <div className="min-w-0 flex-1">
          <h2 className="home-h">{tr("section.tasks")}</h2>
          <p>{siteFilter ? `${siteFilter}, ${headline}` : headline}</p>
        </div>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent(QUICK_TASK_EVENT, { detail: { siteName: siteFilter || undefined } }))}
          aria-label={tr("plus.task")}
          title={tr("plus.task")}
          className="tb-new"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
        </button>
      </header>

      <RoomsToday />

      {open.length > 0 && <ul className="tb2-list">{open.slice(0, more ? undefined : LIMIT).map(row)}</ul>}
      {open.length > LIMIT && (
        <button type="button" onClick={() => setMore((v) => !v)} className="tb2-more" aria-expanded={more}>
          {more ? tr("tasks.less") : `${tr("tasks.more")} (${open.length - LIMIT})`}
          {chevron(more)}
        </button>
      )}

      {finished.length > 0 && (
        <div className="tb2-done">
          <h3>
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden><circle cx="12" cy="12" r="11" fill="currentColor" /><path d="m7.4 12.4 3.1 3.1 6.1-6.6" fill="none" stroke="#fff" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {tr("tasks.doneToday")}
            <span>{finished.length}</span>
          </h3>
          <ul className="tb2-list">{finished.slice(0, moreDone ? undefined : LIMIT_DONE).map(row)}</ul>
          {finished.length > LIMIT_DONE && (
            <button type="button" onClick={() => setMoreDone((v) => !v)} className="tb2-more" aria-expanded={moreDone}>
              {moreDone ? tr("tasks.less") : `${tr("tasks.more")} (${finished.length - LIMIT_DONE})`}
              {chevron(moreDone)}
            </button>
          )}
        </div>
      )}

      <button type="button" onClick={onAll} className="tb2-all">
        {allOpen > 1 ? tr("tasks.allN", { n: allOpen }) : tr("tasks.all")}
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
      </button>
    </section>
  );
}
