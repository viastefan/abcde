"use client";

import { useRef, useState } from "react";
import { taskProgress, type Task } from "@/lib/types";
import { Prio, RoomsToday } from "./RoomsPanel";
import TaskCheckRow, { dayWord, taskMeta } from "./TaskCheckRow";
import { useTaskChecks } from "@/lib/taskcheck";
import { useT } from "@/lib/i18n/client";

/**
 * Aufgaben auf „Heute" wie in der App (Stefan, 15.12.2026, TasksCard in
 * HomeView.swift): große Überschrift ohne Karte, offene Aufgaben zum direkten
 * Abhaken, darunter durchgestrichen, was heute fertig wurde (ohne Überschrift, 16.12.2026). Ein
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
  const isOpen = (t: Task) => !taskProgress(t).complete && t.areas.length > 0;
  // Wie `dueTasks` in der App: heute oder überfällig, und was sich wiederholt, steht nur einmal da.
  const newest = new Map<string, Task>();
  for (const t of scoped) {
    if (t.date > today) continue;
    const k = [t.title, t.siteName, t.forEmail].map((x) => (x || "").toLowerCase()).join("|");
    const have = newest.get(k);
    if (!have || have.date < t.date) newest.set(k, t);
  }
  const due = [...newest.values()];
  const order = (x: Task, y: Task) => x.date.localeCompare(y.date) || (x.dueTime || "99").localeCompare(y.dueTime || "99") || (x.room?.index ?? 99) - (y.room?.index ?? 99);
  const open = due.filter(isOpen).sort(order);
  const berlin = (iso?: string) => (iso ? new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date(iso)) : "");
  const finished = due.filter((t) => taskProgress(t).complete && (t.date === today || berlin(t.completedAt) === today));
  // Was beim Öffnen der Seite noch offen war und jetzt fertig ist, kommt mit Bewegung dazu.
  if (!open0.current && tasks.length) open0.current = new Set(open.map((t) => t.id));
  const fresh = (t: Task) => Boolean(open0.current?.has(t.id));
  finished.sort((x, y) => Number(fresh(y)) - Number(fresh(x)) || order(x, y));

  const allOpen = all.filter(isOpen).length;

  // Überfälliges steht in EINEM gekennzeichneten Block (Stefan, 26.12.2026): „Überfällig seit …" einmal im Kopf
  // statt in jeder Zeile. Liegen die Aufgaben an verschiedenen Tagen zurück, nennt die Zeile nur noch ihren Tag.
  const shown = open.slice(0, more ? undefined : LIMIT);
  const late = shown.filter((t) => t.date < today);
  const dueToday = shown.filter((t) => t.date >= today);
  const lateDay = late.length > 0 && late.every((t) => t.date === late[0].date) ? late[0].date : "";

  const row = (t: Task) => {
    const p = taskProgress(t);
    const overdueAs = t.date < today && !p.complete ? (lateDay ? "none" : "day") : "full";
    return (
      <li key={t.id} className={p.complete && fresh(t) ? "is-fresh" : undefined}>
        <TaskCheckRow
          task={t}
          meta={taskMeta(t, today, { isLead, myEmail, members, t: tr, locale, noAreas: true, hideSite: Boolean(siteFilter), overdueAs })}
          onOpen={() => onOpen(t)}
          trailing={<>{t.room && !p.complete && <Prio i={t.room.index} size={24} />}{p.total > 1 && <span className={`tb2-n ${p.complete ? "is-on" : ""}`}>{p.done}/{p.total}</span>}</>}
        />
      </li>
    );
  };
  const chevron = (up: boolean) => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ transform: up ? "rotate(180deg)" : undefined, transition: "transform .3s cubic-bezier(.32,.72,0,1)" }}><path d="M6 9l6 6 6-6" /></svg>
  );

  return (
    <section className={`tb2 ${className}`} aria-label={tr("section.tasks")}>
      {/* Kopf wie in der App: nur die Überschrift. Neu anlegen geht über das Plus oben rechts. */}
      {/* Kein „Alle ansehen" unten: die Überschrift mit Zahl und Pfeil öffnet alle (Stefan, 26.12.2026, 20:16). */}
      <h2 className="home-h">
        <button type="button" onClick={onAll} className="home-go" aria-label={allOpen > 1 ? tr("tasks.allN", { n: allOpen }) : tr("tasks.all")}>
          {tr("section.tasks")}{allOpen > 0 && <span>{allOpen}</span>}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </h2>

      <RoomsToday />

      {/* Alles Weitere in einem Kasten wie beim Schnellzugriff (Stefan, 26.12.2026, 20:08). */}
      <div className="tb2-card">
      {open.length === 0 && <p className="tb2-empty">{due.length === 0 ? tr("tasks.nothingToday") : tr("tasks.allDoneShort")}</p>}
      {late.length > 0 && (
        <div className="tb2-late" role="group" aria-label={tr("task.overdue")}>
          <p className="tb2-late-h">
            <b>{tr("task.overdue")}</b>
            {lateDay && <span>{tr("task.sinceDay", { day: dayWord(lateDay, today, tr, locale) })}</span>}
          </p>
          <ul className="tb2-list">{late.map(row)}</ul>
        </div>
      )}
      {dueToday.length > 0 && <ul className="tb2-list">{dueToday.map(row)}</ul>}
      {open.length > LIMIT && (
        <button type="button" onClick={() => setMore((v) => !v)} className="tb2-more" aria-expanded={more}>
          {more ? tr("tasks.less") : `${tr("tasks.more")} (${open.length - LIMIT})`}
          {chevron(more)}
        </button>
      )}

      {finished.length > 0 && (
        <div className="tb2-done" role="group" aria-label={tr("tasks.doneToday")}>
          <ul className="tb2-list">{finished.slice(0, moreDone ? undefined : LIMIT_DONE).map(row)}</ul>
          {finished.length > LIMIT_DONE && (
            <button type="button" onClick={() => setMoreDone((v) => !v)} className="tb2-more" aria-expanded={moreDone}>
              {moreDone ? tr("tasks.less") : `${tr("tasks.more")} (${finished.length - LIMIT_DONE})`}
              {chevron(moreDone)}
            </button>
          )}
        </div>
      )}

      </div>
    </section>
  );
}
