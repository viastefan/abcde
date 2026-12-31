"use client";

import { Prio } from "./RoomsPanel";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import ObjectIcon from "./ObjectIcon";
import EmptyState from "./EmptyState";
import { taskProgress, type Task, type TaskArea } from "@/lib/types";
import type { TaskExplain } from "@/lib/taskexplain";
import { TaskIcon, taskIconColor, taskIconTint } from "@/lib/taskicons";
import AreaSheet, { type Viewer } from "./AreaSheet";
import TaskCheckRow, { dayWord, isOverdue, taskMeta } from "./TaskCheckRow";
import { useTaskChecks } from "@/lib/taskcheck";
import { useT } from "@/lib/i18n/client";

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Aufgaben, neu gebaut (Stefan, 13.12.2026). REGEL: keine kleinen,
 * dünnen Zusatztexte, die keiner liest. Stand, Bereiche und Fortschritt
 * zeigen sich als Form und Bewegung: Ring, der sich zeichnet, Bereichs-
 * Symbole, die sich füllen, Zahl, die hochzählt. Text nur, wo er
 * wirklich etwas sagt (Titel, Bereich, „Worauf achten"), nie unter 14 px
 * und nie in dünnem Schnitt.
 */

/** Fortschritts-Ring: zeichnet sich beim Erscheinen von null auf, Haken bei 100 %. */
function ProgressRing({ done, total, size = 46 }: { done: number; total: number; size?: number }) {
  const { t } = useT();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
    return () => cancelAnimationFrame(r);
  }, []);
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? done / total : 0;
  const complete = total > 0 && done >= total;
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center transition-colors duration-500 ${complete ? "text-live" : "text-primary"}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" className="task-ring-track" strokeWidth="4.5" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - (shown ? frac : 0))}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset .9s cubic-bezier(.32,.72,0,1)" }}
        />
      </svg>
      {complete ? (
        <svg key="done" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" className="animate-check absolute" aria-hidden>
          <path d="M4 12.5l5 5L20 6.5" className="animate-checkdraw" />
        </svg>
      ) : (
        <span className="absolute text-[14px] font-bold tabular-nums text-ink">
          {done}/{total}
        </span>
      )}
      <span className="sr-only">{t("tasks.areasDone", { done, total })}</span>
    </span>
  );
}

/** Zahl zählt beim Erscheinen und bei Änderung weich hoch. */
function useCountUp(target: number, ms = 700) {
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      const val = Math.round(a + (target - a) * e);
      setV(val);
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

/** Bereich als Symbol: getönt offen, gefüllt erledigt (statt „3 Bereiche"-Text). */
function AreaDot({ area, size = 28, delay = 0 }: { area: TaskArea; size?: number; delay?: number }) {
  return (
    <span
      title={area.label}
      className="task-dot grid shrink-0 place-items-center rounded-full transition-all duration-500"
      style={{
        width: size,
        height: size,
        animationDelay: `${delay}ms`,
        ...(area.done
          ? { backgroundColor: taskIconColor(area.icon), color: "#ffffff" }
          : { backgroundColor: taskIconTint(area.icon), color: taskIconColor(area.icon) }),
      }}
    >
      <TaskIcon icon={area.icon} size={Math.round(size * 0.52)} />
    </span>
  );
}

function AreaRow({
  task,
  area,
  index,
  viewer,
  onChanged,
}: {
  task: Task;
  area: TaskArea;
  index: number;
  viewer?: Viewer;
  onChanged: () => Promise<void> | void;
}) {
  const { t } = useT();
  // Bereichs-Sheet (13.12.2026): die ganze Zeile öffnet den Arbeitsplatz
  // dieses Bereichs; abhaken, Fotos und Notizen laufen dort.
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState(false);
  const done = area.done;
  const openIssues = (task.issues || []).filter((i) => i.areaId === area.id && !i.resolvedAt).length;
  const lastPhoto = area.photos?.length ? area.photos[area.photos.length - 1].url : area.photoUrl;
  const lastNote = area.notes?.length ? area.notes[area.notes.length - 1].text : area.note;

  return (
    <li className="task-row-in" style={{ animationDelay: `${index * 55}ms` }}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={t("tasks.openArea", { area: area.label })}
        className={`area-row flex min-h-[60px] w-full items-center gap-3.5 rounded-[20px] p-2 text-left ${done ? "" : "task-row"} ${flash ? "area-flash" : ""}`}
      >
        <span
          className={`relative grid h-12 w-12 shrink-0 place-items-center rounded-full transition-all duration-500 ${done ? "scale-95" : ""}`}
          style={done ? { backgroundColor: taskIconColor(area.icon), color: "#ffffff" } : { backgroundColor: taskIconTint(area.icon), color: taskIconColor(area.icon) }}
        >
          <TaskIcon icon={area.icon} size={23} />
          {done && (
            <span key={flash ? "f" : "n"} className="animate-check absolute -bottom-0.5 -right-0.5 grid h-5 w-5 place-items-center rounded-full bg-live text-white ring-2 ring-[var(--task-card)]">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M4 12.5l5 5L20 6.5" className="animate-checkdraw" />
              </svg>
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[17px] font-semibold tracking-tight transition-colors duration-300 ${done ? "text-soft" : ""}`}>
            <span className={`task-strike ${done ? "is-done" : ""}`}>{area.label}</span>
          </span>
          {(lastPhoto || lastNote) && (
            <span className="mt-1 flex items-center gap-2">
              {lastPhoto && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={lastPhoto} alt="" className="h-8 w-8 rounded-[10px] object-cover" />
              )}
              {lastNote && <span className="truncate text-[14px] font-medium text-soft">{lastNote}</span>}
            </span>
          )}
        </span>
        {area.room && !done && <Prio i={area.room.index} size={24} />}
        {openIssues > 0 && (
          <span className="tg tg-red grid h-7 min-w-7 place-items-center rounded-full px-2 text-[14px] font-bold tabular-nums" aria-label={t("tasks.nOpen", { n: openIssues })}>
            {openIssues}
          </span>
        )}
        <span className="area-chev grid h-8 w-8 shrink-0 place-items-center rounded-full text-soft" aria-hidden>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </span>
      </button>
      <AreaSheet
        open={open}
        onClose={() => setOpen(false)}
        task={task}
        area={area}
        viewer={viewer}
        onChanged={onChanged}
        onDone={() => {
          // Draußen setzt sich das Häkchen und die Zeile leuchtet kurz auf,
          // sobald das Sheet hinausgleitet.
          window.setTimeout(() => {
            setFlash(true);
            window.setTimeout(() => setFlash(false), 900);
          }, 260);
        }}
      />
    </li>
  );
}

export function TaskCard({
  task,
  onChanged,
  defaultOpen = false,
  index = 0,
  viewer,
}: {
  task: Task & { explain?: TaskExplain };
  onChanged: () => Promise<void> | void;
  defaultOpen?: boolean;
  index?: number;
  viewer?: Viewer;
}) {
  const { t: tr, locale } = useT();
  const [open, setOpen] = useState(defaultOpen);
  const progress = taskProgress(task);
  const wasComplete = useRef(progress.complete);
  const [celebrate, setCelebrate] = useState(false);
  useEffect(() => {
    if (progress.complete && !wasComplete.current) {
      setCelebrate(true);
      const t = window.setTimeout(() => setCelebrate(false), 900);
      wasComplete.current = true;
      return () => window.clearTimeout(t);
    }
    wasComplete.current = progress.complete;
  }, [progress.complete]);

  const iconName = task.siteName || task.title;
  const notToday = task.date !== todayStr();

  return (
    <article
      className={`task-card task-card-in rounded-[28px] p-4 ${celebrate ? "task-celebrate" : ""}`}
      style={{ animationDelay: `${index * 70}ms` }}
    >
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3.5 text-left" aria-expanded={open}>
        <ObjectIcon name={iconName} size={52} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[18.5px] font-bold leading-[1.18] tracking-tight">{task.title}</span>
          <span className="mt-2 flex flex-wrap items-center gap-1.5">
            {task.areas.map((a, i) => (
              <AreaDot key={a.id} area={a} size={26} delay={index * 70 + i * 60 + 200} />
            ))}
            {(task.dueTime || notToday) && (
              <span className="ml-1 rounded-full bg-fill px-2.5 py-1 text-[14px] font-semibold tabular-nums text-ink">
                {notToday ? new Date(`${task.date}T12:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short" }) : ""}
                {notToday && task.dueTime ? ", " : ""}
                {task.dueTime ? tr("task.until", { time: task.dueTime }) : ""}
              </span>
            )}
          </span>
        </span>
        <ProgressRing done={progress.done} total={progress.total} />
      </button>

      <div className="grid transition-[grid-template-rows] duration-500" style={{ gridTemplateRows: open ? "1fr" : "0fr", transitionTimingFunction: "cubic-bezier(.32,.72,0,1)" }}>
        <div className="min-h-0 overflow-hidden">
          {task.explain?.note && (
            <p className="mx-1 mt-4 flex gap-2.5 rounded-[18px] bg-fill px-4 py-3 text-[15px] font-medium leading-snug">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-pause" aria-hidden>
                <path d="M12 9v4M12 17h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
              </svg>
              <span>{task.explain.note}</span>
            </p>
          )}
          {open && (
            <ul className="mt-3 flex flex-col gap-1">
              {task.areas.map((area, i) => (
                <AreaRow key={area.id} task={task} area={area} index={i} viewer={viewer} onChanged={onChanged} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * Aufgabe als Abhak-Zeile auf der Aufgaben-Seite (14.12.2026): Kreis
 * hakt alles ab, ein Tipp auf die Zeile klappt die Bereiche auf. Dort
 * läuft unverändert das Bereichs-Sheet (Fotos, Notizen, Mängel).
 */
function TaskListRow({
  task,
  today,
  viewer,
  onChanged,
  defaultOpen = false,
  index = 0,
  hideSite = false,
  overdueAs,
}: {
  task: Task & { explain?: TaskExplain };
  today: string;
  viewer?: Viewer;
  onChanged: () => Promise<void> | void;
  defaultOpen?: boolean;
  index?: number;
  hideSite?: boolean;
  overdueAs?: "full" | "day" | "none";
}) {
  const { t, locale } = useT();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <li className="task-row-in" style={{ animationDelay: `${index * 45}ms` }}>
      <TaskCheckRow
        task={task}
        meta={taskMeta(task, today, { t, locale, hideSite, overdueAs })}
        open={open}
        onOpen={() => setOpen((v) => !v)}
        trailing={
          <svg
            width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden
            className={`shrink-0 text-soft transition-transform duration-300 ${open ? "rotate-90" : ""}`}
          >
            <path d="M9 5l7 7-7 7" />
          </svg>
        }
      />
      <div className="grid transition-[grid-template-rows] duration-500" style={{ gridTemplateRows: open ? "1fr" : "0fr", transitionTimingFunction: "cubic-bezier(.32,.72,0,1)" }}>
        <div className="min-h-0 overflow-hidden">
          {task.explain?.note && (
            <p className="ml-[52px] mt-1 rounded-[16px] bg-fill px-4 py-3 text-[15px] font-medium leading-snug">{task.explain.note}</p>
          )}
          {open && (
            <ul className="ml-[44px] mt-1 flex flex-col gap-1 pb-2">
              {task.areas.map((area, i) => (
                <AreaRow key={area.id} task={task} area={area} index={i} viewer={viewer} onChanged={onChanged} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </li>
  );
}

/**
 * Zeilen eines Objekts. Überfälliges steht in EINEM gekennzeichneten Block (Stefan, 26.12.2026), „Überfällig seit …"
 * einmal im Kopf statt in jeder Zeile; liegen die Tage auseinander, nennt die Zeile nur noch ihren Tag.
 */
function SiteTaskRows({ tasks, today, viewer, onChanged }: { tasks: (Task & { explain?: TaskExplain })[]; today: string; viewer?: Viewer; onChanged: () => Promise<void> | void }) {
  const { t, locale } = useT();
  const late = tasks.filter((x) => isOverdue(x, today));
  const rest = tasks.filter((x) => !isOverdue(x, today));
  const lateDay = late.length > 0 && late.every((x) => x.date === late[0].date) ? late[0].date : "";
  return (
    <>
      {late.length > 0 && (
        <div className="tb2-late is-in" role="group" aria-label={t("task.overdue")}>
          <p className="tb2-late-h">
            <b>{t("task.overdue")}</b>
            {lateDay && <span>{t("task.sinceDay", { day: dayWord(lateDay, today, t, locale) })}</span>}
          </p>
          <ul>{late.map((x, i) => <TaskListRow key={x.id} task={x} today={today} onChanged={onChanged} index={i} viewer={viewer} hideSite overdueAs={lateDay ? "none" : "day"} />)}</ul>
        </div>
      )}
      {rest.length > 0 && <ul>{rest.map((x, i) => <TaskListRow key={x.id} task={x} today={today} onChanged={onChanged} index={late.length + i} viewer={viewer} hideSite />)}</ul>}
    </>
  );
}

/** Aufgaben je Objekt; Reihenfolge = erstes Auftreten (überfällig zuerst). */
function groupBySite<T extends Task>(list: T[], none: string): { name: string; tasks: T[] }[] {
  const map = new Map<string, T[]>();
  for (const t of list) {
    const k = (t.siteName || "").trim() || none;
    const arr = map.get(k);
    if (arr) arr.push(t);
    else map.set(k, [t]);
  }
  return [...map.entries()].map(([name, tasks]) => ({ name, tasks }));
}

/** Kopf eines Objekts: Bild, Name, Stand. */
function TaskSiteHead({ g }: { g: { name: string; tasks: Task[] } }) {
  const all = g.tasks.flatMap((t) => t.areas || []);
  return (
    <header className="tv-head">
      <ObjectIcon name={g.name} size={52} mark />
      <h3>{g.name}</h3>
      {all.length > 0 && <span>{all.filter((a) => a.done).length}/{all.length}</span>}
    </header>
  );
}

/**
 * Aufgaben des Tages: oben der Tagesstand als große Zahl und eine
 * Leiste, die sich je Bereich füllt; darunter die offenen Aufgaben als
 * Karten, erledigte eingeklappt.
 */
export default function TasksView({
  heading = true,
  action,
}: {
  heading?: boolean;
  /** Eine Aktion rechts neben dem Tagesstand (z. B. „Neu"). */
  action?: ReactNode;
}) {
  const { t: tr } = useT();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [doneOpen, setDoneOpen] = useState<boolean | null>(null);
  const [viewer, setViewer] = useState<Viewer | undefined>();
  const overlay = useTaskChecks();
  const kept = useRef(new Set<string>());

  const load = useCallback(async () => {
    const res = await fetch("/api/tasks", { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      const d = await res.json();
      setTasks(d.tasks || []);
      if (d.viewer) setViewer(d.viewer);
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    void load();
    const refresh = () => void load();
    window.addEventListener("schifta:tasks-changed", refresh);
    window.addEventListener("schifta:live-tick", refresh);
    return () => { window.removeEventListener("schifta:tasks-changed", refresh); window.removeEventListener("schifta:live-tick", refresh); };
  }, [load]);

  const today = todayStr();
  const relevant = tasks.filter((t) => t.date <= today).map(overlay);
  // Überfällige zuerst, dann nach Uhrzeit. Was hier gerade abgehakt
  // wurde, bleibt ruhig an seinem Platz (zum Zurücknehmen).
  const open = relevant
    .filter((t) => !taskProgress(t).complete || kept.current.has(t.id))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.dueTime || "99").localeCompare(b.dueTime || "99"));
  for (const t of open) kept.current.add(t.id);
  const done = relevant.filter((t) => taskProgress(t).complete && t.date === today && !kept.current.has(t.id));
  const todays = relevant.filter((t) => t.date === today);
  const allAreas = todays.flatMap((t) => t.areas);
  const doneAreas = allAreas.filter((a) => a.done).length;
  const shownDone = useCountUp(doneAreas);
  // Ist nichts mehr offen, zeigt die Seite gleich, was geschafft ist.
  const showDone = doneOpen ?? open.length === 0;
  if (!loaded) return null;

  const left = allAreas.length - doneAreas;
  const top = (
    <div className="tv-top">
      {allAreas.length > 0 ? (
        <>
          <ProgressRing done={doneAreas} total={allAreas.length} size={92} />
          <div className="min-w-0 flex-1">
            <p className="tv-big" aria-label={tr("tasks.areasDone", { done: doneAreas, total: allAreas.length })}>
              {left === 0 ? tr("tasks.allDone") : tr("tasks.left", { n: left })}
            </p>
            <p className="tv-sub">{tr("tasks.areasDone", { done: shownDone, total: allAreas.length })}</p>
          </div>
        </>
      ) : (
        <span />
      )}
      {action}
    </div>
  );
  const groups = groupBySite(open, tr("tasks.noSite"));

  if (relevant.length === 0) {
    if (!action && !heading) return null;
    return (
      <section className="mt-6">
        {heading && <h3 className="text-section font-bold tracking-tight">{tr("section.tasks")}</h3>}
        {top}
        <div className="leer-mitte"><EmptyState title={tr("tasks.emptyTitle")} ways={[
          { label: tr("way.task"), go: () => window.dispatchEvent(new CustomEvent("schifta:create-menu", { detail: "create:task" })) },
          { label: tr("way.nello"), nello: true, go: () => window.dispatchEvent(new CustomEvent("schifta:create-menu", { detail: `say:${tr("say.task1")}` })) },
        ]} /></div>
      </section>
    );
  }

  return (
    <section className="mt-6">
      {heading && <h3 className="text-section font-bold tracking-tight">{tr("section.tasks")}</h3>}
      {top}
      {/* Ein Objekt braucht keinen Kasten; bei mehreren bekommt jedes seinen (Stefan, 15.12.2026). */}
      {groups.length === 1 ? (
        <div className="tv-one">
          <TaskSiteHead g={groups[0]} />
          <SiteTaskRows tasks={groups[0].tasks} today={today} viewer={viewer} onChanged={load} />
        </div>
      ) : (
        <div className="tv-grid">
          {groups.map((g, gi) => (
            <section key={g.name} className="tv-card task-row-in" style={{ animationDelay: `${gi * 60}ms` }}>
              <TaskSiteHead g={g} />
              <SiteTaskRows tasks={g.tasks} today={today} viewer={viewer} onChanged={load} />
            </section>
          ))}
        </div>
      )}
      {done.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setDoneOpen(!showDone)}
            aria-expanded={showDone}
            className="tv-done mt-10 flex w-full items-center gap-2.5 text-left text-[22px] font-bold tracking-tight transition active:opacity-70"
          >
            {tr("task.done")}
            <span className="grid h-7 min-w-7 place-items-center rounded-full px-2 text-[14px] font-bold tabular-nums tg tg-green">{done.length}</span>
            <svg
              width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden
              className={`ml-auto shrink-0 text-soft transition-transform duration-300 ${showDone ? "rotate-90" : ""}`}
            >
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
          <div className="grid transition-[grid-template-rows] duration-500" style={{ gridTemplateRows: showDone ? "1fr" : "0fr", transitionTimingFunction: "cubic-bezier(.32,.72,0,1)" }}>
            <div className="min-h-0 overflow-hidden">
              <ul className="flex flex-col pt-2">
                {showDone && done.map((t, i) => <TaskListRow key={t.id} task={t} today={today} onChanged={load} index={i} viewer={viewer} />)}
              </ul>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
