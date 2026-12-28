"use client";

import { useEffect, useRef, useState } from "react";
import { taskProgress, type Task } from "@/lib/types";
import { Prio, RoomsToday } from "./RoomsPanel";
import Avatar from "./Avatar";
import ObjectIcon from "./ObjectIcon";
import TaskCheckRow, { dayWord, taskMeta } from "./TaskCheckRow";
import { useTaskChecks } from "@/lib/taskcheck";
import { useT } from "@/lib/i18n/client";

/**
 * Aufgaben auf „Heute" wie in der App (Stefan, 15.12.2026, TasksCard in
 * HomeView.swift): große Überschrift ohne Karte, offene Aufgaben zum direkten
 * Abhaken, darunter durchgestrichen, was heute fertig wurde (ohne Überschrift, 16.12.2026). Ein
 * Haken lässt die Aufgabe sichtbar dorthin wandern, ein Tipp holt sie zurück.
 * Dieselbe Quelle wie die Aufgaben-Seite (lib/taskcheck).
 * `wide` (breiter Rechner, 28.12.2026): dieselben Aufgaben als Liste mit Spalten oder als Tafel nach Objekt oder Person.
 */
type View = "list" | "site" | "person";
const VIEW_KEY = "schifta:tasks-view";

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
  wide = false,
}: {
  tasks: Task[];
  today: string;
  siteFilter: string;
  isLead: boolean;
  myEmail: string;
  members: { name: string; email: string; avatarUrl?: string }[];
  onOpen: (t: Task) => void;
  onAll: () => void;
  className?: string;
  wide?: boolean;
}) {
  const { t: tr, locale } = useT();
  const overlay = useTaskChecks();
  const open0 = useRef<Set<string> | null>(null);
  const [more, setMore] = useState(false);
  const [moreDone, setMoreDone] = useState(false);
  const [view, setView] = useState<View>("list");
  useEffect(() => {
    try { const v = localStorage.getItem(VIEW_KEY); if (v === "site" || (v === "person" && isLead)) setView(v); } catch { /* egal */ }
  }, [isLead]);
  const pick = (v: View) => { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* egal */ } };
  const LIMIT = wide ? 8 : 5;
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
          trailing={<>{t.room && !p.complete && <Prio i={t.room.index} size={24} />}</>}
        />
      </li>
    );
  };
  const chevron = (up: boolean) => (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ transform: up ? "rotate(180deg)" : undefined, transition: "transform .3s cubic-bezier(.32,.72,0,1)" }}><path d="M6 9l6 6 6-6" /></svg>
  );

  if (wide) {
    const person = (x: Task) => members.find((m) => m.email.toLowerCase() === x.forEmail.toLowerCase());
    const nameOf = (x: Task) => person(x)?.name || taskMeta({ ...x, siteName: undefined, date: today, dueTime: undefined }, today, { isLead: true, members, t: tr, locale, noAreas: true });
    const dueOf = (x: Task) => taskMeta({ ...x, siteName: undefined }, today, { t: tr, locale, noAreas: true, overdueAs: "full" }) || dayWord(x.date, today, tr, locale);
    const lateOf = (x: Task) => x.date < today && !taskProgress(x).complete;
    const line = (x: Task) => (
      <li key={x.id} className={taskProgress(x).complete && fresh(x) ? "is-fresh" : undefined}>
        <TaskCheckRow task={x} meta="" onOpen={() => onOpen(x)} trailing={<>
          <span className="tv-c">{x.siteName && <><ObjectIcon name={x.siteName} size={24} /><span>{x.siteName}</span></>}</span>
          {isLead && <span className="tv-c"><Avatar name={nameOf(x)} email={x.forEmail} avatarUrl={person(x)?.avatarUrl} size={24} noMenu /><span>{nameOf(x)}</span></span>}
          <span className={lateOf(x) ? "tv-c is-late" : "tv-c"}>{dueOf(x)}</span>
          <span className="tv-c">{x.room && !taskProgress(x).complete && <Prio i={x.room.index} size={24} />}</span>
        </>} />
      </li>
    );
    const groups = new Map<string, Task[]>();
    for (const x of [...open, ...finished]) {
      const k = view === "site" ? x.siteName || "" : x.forEmail.toLowerCase();
      groups.set(k, [...(groups.get(k) || []), x]);
    }
    const views: [View, string][] = [["list", tr("tv.list")], ["site", tr("tv.site")], ...(isLead ? [["person", tr("tv.person")] as [View, string]] : [])];
    return (
      <section className="tb2 tv" aria-label={tr("section.tasks")}>
        <header className="tv-head">
          <h2><button type="button" onClick={onAll} aria-label={allOpen > 1 ? tr("tasks.allN", { n: allOpen }) : tr("tasks.all")}>{tr("section.tasks")}{allOpen > 0 && <span>{allOpen}</span>}</button></h2>
          {due.length > 0 && <div className="tv-tabs" role="group" aria-label={tr("tv.view")}>{views.map(([v, label]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => pick(v)}>{label}</button>)}</div>}
        </header>
        <RoomsToday />
        {due.length === 0 ? <p className="tb2-empty">{tr("tasks.nothingToday")}</p> : view === "list" ? (
          <div className={isLead ? "tv-list" : "tv-list is-own"}>
            <div className="tv-cols" aria-hidden><span>{tr("tv.task")}</span><span>{tr("tv.cSite")}</span>{isLead && <span>{tr("tv.cPerson")}</span>}<span>{tr("tv.due")}</span><span>{tr("tv.prio")}</span></div>
            {open.length === 0 && <p className="tb2-empty">{tr("tasks.allDoneShort")}</p>}
            <ul>{shown.map(line)}</ul>
            {finished.length > 0 && <ul className="tb2-done">{finished.slice(0, moreDone ? undefined : LIMIT_DONE).map(line)}</ul>}
            {open.length > LIMIT && <button type="button" onClick={() => setMore((v) => !v)} className="td-more" aria-expanded={more}>{more ? tr("tasks.less") : `${tr("tasks.more")} (${open.length - LIMIT})`}</button>}
            {finished.length > LIMIT_DONE && <button type="button" onClick={() => setMoreDone((v) => !v)} className="td-more" aria-expanded={moreDone}>{tr("tasks.doneToday")}: {moreDone ? tr("tasks.less") : `${tr("tasks.more")} (${finished.length - LIMIT_DONE})`}</button>}
          </div>
        ) : (
          <div className="tv-board">
            {[...groups].map(([k, list]) => (
              <section key={k || "-"} aria-label={view === "site" ? k || tr("tasks.noSite") : nameOf(list[0])}>
                <h3>{view === "site" ? <>{k && <ObjectIcon name={k} size={24} />}<b>{k || tr("tasks.noSite")}</b></> : <><Avatar name={nameOf(list[0])} email={k} avatarUrl={person(list[0])?.avatarUrl} size={24} noMenu /><b>{nameOf(list[0])}</b></>}<span>{list.filter(isOpen).length || ""}</span></h3>
                <ul>{list.map((x) => (
                  <li key={x.id}>
                    <TaskCheckRow task={x} meta={taskMeta(x, today, { isLead: isLead && view === "site", myEmail, members, t: tr, locale, noAreas: true, hideSite: view === "site" })} onOpen={() => onOpen(x)} trailing={x.room && !taskProgress(x).complete ? <Prio i={x.room.index} size={24} /> : undefined} />
                  </li>
                ))}</ul>
              </section>
            ))}
          </div>
        )}
      </section>
    );
  }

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
