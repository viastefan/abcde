"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import ObjectIcon from "./ObjectIcon";
import EmptyState from "./EmptyState";
import { taskProgress, type Task, type TaskArea } from "@/lib/types";
import type { TaskExplain } from "@/lib/taskexplain";
import { TaskIcon, taskIconColor, taskIconTint } from "@/lib/taskicons";

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Foto clientseitig verkleinern (max. 1280 px, JPEG) — wie bei der Session-Story. */
function downscale(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return reject(new Error("canvas"));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.82));
    };
    img.onerror = reject;
    img.src = url;
  });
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
      <span className="sr-only">{done} von {total} Bereichen erledigt</span>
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
  onChanged,
}: {
  task: Task;
  area: TaskArea;
  index: number;
  onChanged: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false);
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [note, setNote] = useState(area.note || "");
  const [photo, setPhoto] = useState<string | undefined>(undefined);
  const fileRef = useRef<HTMLInputElement>(null);
  const done = optimistic ?? area.done;

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    await fetch("/api/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: task.id, action: "toggle", areaId: area.id, ...body }),
    }).catch(() => undefined);
    await onChanged();
    setOptimistic(null);
    setBusy(false);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setPhoto(await downscale(file));
    } catch {
      /* Foto optional */
    }
  }

  return (
    <li className="task-row-in" style={{ animationDelay: `${index * 55}ms` }}>
      <div className={`flex items-center gap-3 rounded-[20px] p-2 transition-colors duration-300 ${done ? "" : "task-row"}`}>
        <button
          type="button"
          onClick={() => {
            if (busy) return;
            setOptimistic(!done);
            void patch({ done: !done });
          }}
          aria-pressed={done}
          aria-label={done ? `„${area.label}" wieder öffnen` : `„${area.label}" abhaken`}
          className="flex min-w-0 flex-1 items-center gap-3.5 text-left transition active:scale-[0.98]"
        >
          <span
            className={`relative grid h-12 w-12 shrink-0 place-items-center rounded-full transition-all duration-500 ${done ? "scale-95" : ""}`}
            style={
              done
                ? { backgroundColor: taskIconColor(area.icon), color: "#ffffff" }
                : { backgroundColor: taskIconTint(area.icon), color: taskIconColor(area.icon) }
            }
          >
            <TaskIcon icon={area.icon} size={23} />
            {done && (
              <span className="animate-check absolute -bottom-0.5 -right-0.5 grid h-5 w-5 place-items-center rounded-full bg-live text-white ring-2 ring-[var(--task-card)]">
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
            {(area.photoUrl || area.note) && (
              <span className="mt-1 flex items-center gap-2">
                {area.photoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={area.photoUrl} alt="" className="h-8 w-8 rounded-[10px] object-cover" />
                )}
                {area.note && <span className="truncate text-[14px] font-medium text-soft">{area.note}</span>}
              </span>
            )}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setEditorOpen((v) => !v)}
          aria-label={`Foto oder Notiz zu „${area.label}"`}
          aria-expanded={editorOpen}
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-full transition active:scale-90 ${editorOpen ? "bg-fill text-ink" : "text-faint hover:text-ink"}`}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h1.6l1.7-2.4A1.5 1.5 0 0 1 10 3.8h4a1.5 1.5 0 0 1 1.2.8L16.9 7h1.6A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5z" />
            <circle cx="12" cy="12.6" r="3.4" />
          </svg>
        </button>
      </div>

      <div className="grid transition-[grid-template-rows] duration-500" style={{ gridTemplateRows: editorOpen ? "1fr" : "0fr", transitionTimingFunction: "cubic-bezier(.32,.72,0,1)" }}>
        <div className="min-h-0 overflow-hidden">
          <div className="flex flex-col gap-2 pb-2 pl-[70px] pr-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="rounded-full bg-fill px-4 py-2.5 text-[14px] font-semibold transition active:scale-95"
              >
                {photo || area.photoUrl ? "Foto ersetzen" : "Foto"}
              </button>
              {(photo || area.photoUrl) && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo || area.photoUrl} alt="" className="h-10 w-10 rounded-xl object-cover" />
              )}
              <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
            </div>
            <div className="flex gap-2">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Notiz"
                className="min-w-0 flex-1 rounded-2xl bg-fill px-4 py-2.5 text-[15px] outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/50"
              />
              <button
                type="button"
                onClick={async () => {
                  await patch({ note, ...(photo ? { photo } : {}) });
                  setPhoto(undefined);
                  setEditorOpen(false);
                }}
                disabled={busy}
                className="shrink-0 rounded-full bg-primary px-4 py-2.5 text-[14px] font-semibold text-white transition active:scale-95 disabled:opacity-50"
              >
                Speichern
              </button>
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}

export function TaskCard({
  task,
  onChanged,
  defaultOpen = false,
  index = 0,
}: {
  task: Task & { explain?: TaskExplain };
  onChanged: () => Promise<void> | void;
  defaultOpen?: boolean;
  index?: number;
}) {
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
                {notToday ? new Date(`${task.date}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short" }) : ""}
                {notToday && task.dueTime ? ", " : ""}
                {task.dueTime ? `bis ${task.dueTime}` : ""}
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
                <AreaRow key={area.id} task={task} area={area} index={i} onChanged={onChanged} />
              ))}
            </ul>
          )}
        </div>
      </div>
    </article>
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
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/tasks", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setTasks((await res.json()).tasks || []);
    setLoaded(true);
  }, []);

  useEffect(() => {
    void load();
    const refresh = () => void load();
    window.addEventListener("schifta:tasks-changed", refresh);
    return () => window.removeEventListener("schifta:tasks-changed", refresh);
  }, [load]);

  const today = todayStr();
  const relevant = tasks.filter((t) => t.date <= today);
  const open = relevant.filter((t) => !taskProgress(t).complete);
  const done = relevant.filter((t) => taskProgress(t).complete && t.date === today);
  const todays = relevant.filter((t) => t.date === today);
  const allAreas = todays.flatMap((t) => t.areas);
  const doneAreas = allAreas.filter((a) => a.done).length;
  const shownDone = useCountUp(doneAreas);
  const [barIn, setBarIn] = useState(false);
  useEffect(() => {
    if (!loaded) return;
    const r = requestAnimationFrame(() => requestAnimationFrame(() => setBarIn(true)));
    return () => cancelAnimationFrame(r);
  }, [loaded]);

  if (!loaded) return null;

  const top = (
    <div className="mt-4 flex items-end justify-between gap-4">
      {allAreas.length > 0 ? (
        <p className="text-[52px] font-bold leading-none tracking-[-0.04em] tabular-nums" aria-label={`${doneAreas} von ${allAreas.length} Bereichen erledigt`}>
          {shownDone}
          <span className="text-soft">/{allAreas.length}</span>
        </p>
      ) : (
        <span />
      )}
      {action}
    </div>
  );

  if (relevant.length === 0) {
    if (!action && !heading) return null;
    return (
      <section className="mt-6">
        {heading && <h3 className="text-section font-bold tracking-tight">Aufgaben</h3>}
        {top}
        <EmptyState title="Alles geschafft!" sub="Keine offenen Aufgaben." />
      </section>
    );
  }

  return (
    <section className="mt-6">
      {heading && <h3 className="text-section font-bold tracking-tight">Aufgaben</h3>}
      {top}
      {allAreas.length > 0 && (
        <div className="mt-4 flex gap-1" aria-hidden>
          {allAreas.map((a, i) => (
            <span key={a.id} className="task-seg h-2.5 flex-1 overflow-hidden rounded-full">
              <span
                className="block h-full rounded-full"
                style={{
                  width: barIn && a.done ? "100%" : "0%",
                  backgroundColor: taskIconColor(a.icon),
                  transition: `width .7s cubic-bezier(.32,.72,0,1) ${i * 70}ms`,
                }}
              />
            </span>
          ))}
        </div>
      )}
      {open.length > 0 && (
        <div className="mt-6 flex flex-col gap-3">
          {open.map((t, i) => (
            <TaskCard key={t.id} task={t} onChanged={load} index={i} defaultOpen={i === 0} />
          ))}
        </div>
      )}
      {done.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setDoneOpen((v) => !v)}
            aria-expanded={doneOpen}
            className="mt-8 flex w-full items-center gap-2.5 text-left text-[19px] font-bold tracking-tight transition active:opacity-70"
          >
            Erledigt
            <span className="grid h-7 min-w-7 place-items-center rounded-full bg-live/15 px-2 text-[14px] font-bold tabular-nums text-live">{done.length}</span>
            <svg
              width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden
              className={`ml-auto shrink-0 text-soft transition-transform duration-300 ${doneOpen ? "rotate-90" : ""}`}
            >
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
          <div className="grid transition-[grid-template-rows] duration-500" style={{ gridTemplateRows: doneOpen ? "1fr" : "0fr", transitionTimingFunction: "cubic-bezier(.32,.72,0,1)" }}>
            <div className="min-h-0 overflow-hidden">
              <div className="flex flex-col gap-3 pt-3">
                {doneOpen && done.map((t, i) => <TaskCard key={t.id} task={t} onChanged={load} index={i} />)}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
