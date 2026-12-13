"use client";

import ObjectIcon from "./ObjectIcon";
import { taskProgress, type Task } from "@/lib/types";
import { QUICK_TASK_EVENT } from "./QuickTask";

/**
 * Aufgaben im Dashboard (13.12.2026, Stefan: „Aufgaben sowieso immer am
 * Dashboard anzeigen, als Container, geil gemacht"). Ein Container,
 * immer da: oben der Tagesfortschritt als Ring mit einem Satz, darunter
 * Überfälliges, dann die heutigen Aufgaben (offen zuerst) und — wenn
 * heute nichts ansteht — die nächsten. Jede Zeile zeigt Objekt, wer,
 * bis wann und die abgehakten Bereiche als feine Leiste.
 */
const first = (name: string) => name.trim().split(/\s+/)[0] || name;

function dayWord(date: string, today: string): string {
  const a = new Date(`${date}T12:00:00`).getTime();
  const b = new Date(`${today}T12:00:00`).getTime();
  const n = Math.round((a - b) / 86400000);
  if (n === 0) return "Heute";
  if (n === 1) return "Morgen";
  if (n === -1) return "Gestern";
  return new Date(`${date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}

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
  const atSite = (t: Task) => !siteFilter || t.siteName === siteFilter || t.title === siteFilter;
  const scoped = tasks.filter(atSite);
  const todays = scoped
    .filter((t) => t.date === today)
    .sort((a, b) => Number(taskProgress(a).complete) - Number(taskProgress(b).complete) || (a.dueTime || "99").localeCompare(b.dueTime || "99"));
  const overdue = scoped.filter((t) => t.date < today && !taskProgress(t).complete).sort((a, b) => b.date.localeCompare(a.date));
  const upcoming = scoped.filter((t) => t.date > today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  const doneN = todays.filter((t) => taskProgress(t).complete).length;
  const pct = todays.length ? Math.round((doneN / todays.length) * 100) : 0;
  const nameOf = (email: string) =>
    email.toLowerCase() === myEmail.toLowerCase() ? "Du" : first(members.find((m) => m.email.toLowerCase() === email.toLowerCase())?.name || email);

  const headline = todays.length
    ? doneN === todays.length
      ? "Heute ist alles erledigt."
      : `${todays.length - doneN} von ${todays.length} heute noch offen.`
    : overdue.length
      ? "Heute steht nichts an."
      : upcoming.length
        ? "Heute steht nichts an. Das kommt als Nächstes."
        : "Gerade keine Aufgaben.";

  const row = (t: Task, label?: string) => {
    const p = taskProgress(t);
    const object = t.siteName || "";
    const meta = [label, object, isLead ? nameOf(t.forEmail) : "", t.dueTime ? `bis ${t.dueTime}` : ""].filter(Boolean).join(", ");
    return (
      <li key={t.id}>
        <button type="button" onClick={() => onOpen(t)} className={`tb-row ${p.complete ? "is-done" : ""}`}>
          <span className={`tb-check ${p.complete ? "is-on" : ""}`} aria-hidden>
            {p.complete ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            ) : object ? (
              <ObjectIcon name={object} size={20} bare />
            ) : null}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[16px] font-bold tracking-tight">{t.title}</span>
            {meta && <span className="block truncate text-[14px] font-medium text-soft">{meta}</span>}
            {p.total > 1 && !p.complete && (
              <span className="tb-bar" aria-hidden>
                <span style={{ width: `${Math.round((p.done / p.total) * 100)}%` }} />
              </span>
            )}
          </span>
          <span className="shrink-0 text-[14px] font-bold tabular-nums text-soft">
            {p.complete ? "Erledigt" : p.total ? `${p.done}/${p.total}` : ""}
          </span>
        </button>
      </li>
    );
  };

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

      {(overdue.length > 0 || todays.length > 0 || upcoming.length > 0) && (
        <ul className="mt-4 flex flex-col gap-1">
          {overdue.slice(0, 3).map((t) => row(t, `Überfällig seit ${dayWord(t.date, today)}`))}
          {todays.slice(0, 6).map((t) => row(t))}
          {todays.length === 0 && upcoming.map((t) => row(t, dayWord(t.date, today)))}
        </ul>
      )}
      <button type="button" onClick={onAll} className="tb-all">
        Alle Aufgaben
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
      </button>
    </section>
  );
}
