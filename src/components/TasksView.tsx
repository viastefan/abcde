"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import EmptyState from "./EmptyState";
import { taskProgress, type Task, type TaskArea } from "@/lib/types";
import type { TaskExplain } from "@/lib/taskexplain";
import AreaTag from "./AreaTag";
import Iris from "./Iris";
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
 * Fortschritts-Ring (SVG) — zeigt den Stand EINMAL: Prozent im Ring
 * (Haken bei 100 %). Der Zähler „x/y Bereiche" steht NICHT zusätzlich
 * darunter (Doppelung entfernt, Ansage Stefan, 11.12.2026).
 */
function ProgressRing({ done, total, size = 48 }: { done: number; total: number; size?: number }) {
  const r = (size - 6) / 2;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? done / total : 0;
  const complete = total > 0 && done >= total;
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center ${complete ? "text-live" : "text-primary"}`}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e9e5df" strokeWidth="4" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset .45s cubic-bezier(.22,1,.36,1)" }}
        />
      </svg>
      {complete ? (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="absolute" aria-hidden>
          <path d="M4 12.5l5 5L20 6.5" />
        </svg>
      ) : (
        <span className="absolute text-[11px] font-bold tabular-nums text-ink">
          {Math.round(frac * 100)}%
        </span>
      )}
    </span>
  );
}

function AreaRow({
  task,
  area,
  onChanged,
}: {
  task: Task;
  area: TaskArea;
  onChanged: () => Promise<void> | void;
}) {
  const [busy, setBusy] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [note, setNote] = useState(area.note || "");
  const [photo, setPhoto] = useState<string | undefined>(undefined);
  const fileRef = useRef<HTMLInputElement>(null);

  async function patch(body: Record<string, unknown>) {
    setBusy(true);
    await fetch("/api/tasks", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: task.id, action: "toggle", areaId: area.id, ...body }),
    }).catch(() => undefined);
    await onChanged();
    setBusy(false);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setPhoto(await downscale(file));
    } catch {
      /* Foto optional — Fehler still ignorieren, Notiz bleibt möglich */
    }
  }

  return (
    <li className="py-3">
      <div className="flex items-center gap-3">
        <span
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition"
          style={
            area.done
              ? { backgroundColor: taskIconColor(area.icon), color: "#ffffff" }
              : { backgroundColor: taskIconTint(area.icon), color: taskIconColor(area.icon) }
          }
        >
          <TaskIcon icon={area.icon} size={23} />
        </span>
        <span className={`min-w-0 flex-1 text-[16px] font-medium leading-snug ${area.done ? "text-soft line-through decoration-line" : ""}`}>
          {area.label}
          {(area.photoUrl || area.note) && (
            <span className="mt-0.5 flex items-center gap-2 text-[12px] font-normal text-faint no-underline">
              {area.photoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={area.photoUrl} alt="" className="h-7 w-7 rounded-lg object-cover ring-1 ring-line" />
              )}
              {area.note && <span className="truncate">{area.note}</span>}
            </span>
          )}
        </span>
        <button
          onClick={() => setEditorOpen((v) => !v)}
          aria-label={`Foto oder Notiz zu „${area.label}"`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-faint transition hover:bg-fill hover:text-ink"
        >
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h1.6l1.7-2.4A1.5 1.5 0 0 1 10 3.8h4a1.5 1.5 0 0 1 1.2.8L16.9 7h1.6A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5z" />
            <circle cx="12" cy="12.6" r="3.4" />
          </svg>
        </button>
        <button
          onClick={() => void patch({ done: !area.done })}
          disabled={busy}
          aria-label={area.done ? `„${area.label}" wieder öffnen` : `„${area.label}" abhaken`}
          aria-pressed={area.done}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition disabled:opacity-50 ${
            area.done ? "bg-ink text-white" : "bg-white ring-2 ring-line hover:ring-ink/40"
          }`}
        >
          {area.done && (
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" className="animate-check" aria-hidden>
              <path d="M4 12.5l5 5L20 6.5" className="animate-checkdraw" />
            </svg>
          )}
        </button>
      </div>

      {editorOpen && (
        <div className="mt-3 flex flex-col gap-2 pl-[60px]">
          <div className="flex items-center gap-2">
            <button
              onClick={() => fileRef.current?.click()}
              className="rounded-full bg-fill px-4 py-2.5 text-[13px] font-semibold transition hover:bg-line"
            >
              {photo || area.photoUrl ? "Foto ersetzen" : "Foto aufnehmen"}
            </button>
            {(photo || area.photoUrl) && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo || area.photoUrl} alt="" className="h-10 w-10 rounded-xl object-cover ring-1 ring-line" />
            )}
            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
          </div>
          <div className="flex gap-2">
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Notiz (optional)"
              className="min-w-0 flex-1 rounded-2xl bg-fill px-4 py-2.5 text-sm outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/70"
            />
            <button
              onClick={async () => {
                await patch({ note, ...(photo ? { photo } : {}) });
                setPhoto(undefined);
                setEditorOpen(false);
              }}
              disabled={busy}
              className="shrink-0 rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
            >
              Speichern
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

/** Kleine KI-Marke am Erklär-Block: IRIS im Kleinformat. */
function KiFigurMini() {
  return <Iris state="idle" tone="grau" size={22} />;
}

export function TaskCard({ task, onChanged, defaultOpen = false }: { task: Task & { explain?: TaskExplain }; onChanged: () => Promise<void> | void; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const progress = taskProgress(task);
  const hasSite = Boolean(task.siteName && task.siteName !== task.title);
  return (
    // Sauber + klar (Stefan, 22:58 Uhr): weicher Schatten statt
    // Ring-Linie (keine Linien in der App), ruhige Hierarchie.
    <article className="rounded-card bg-white p-5 card-soft">
      <button onClick={() => setOpen((v) => !v)} className="flex w-full items-start gap-4 text-left" aria-expanded={open}>
        <ProgressRing done={progress.done} total={progress.total} />
        <span className="min-w-0 flex-1">
          {/* Klare Hierarchie (11.12.2026): Objekt ruhig darüber,
              Aufgabe groß und VOLL lesbar (bis 2 Zeilen, kein „…"
              mitten im Wort), darunter ruhig Meta + Fortschritt
              steht nur im Ring. */}
          {hasSite && (
            <span className="block truncate text-[13px] font-semibold tracking-tight text-soft">{task.siteName}</span>
          )}
          <span className="mt-0.5 line-clamp-2 text-[19px] font-bold leading-[1.15] tracking-tight">
            {task.title}
          </span>
          <span className="mt-1 block text-[13px] font-medium tabular-nums text-soft">
            {task.date !== todayStr() ? `${new Date(`${task.date}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short" })} · ` : ""}
            {progress.total} {progress.total === 1 ? "Bereich" : "Bereiche"}
            {task.dueTime ? ` · bis ${task.dueTime} Uhr` : ""}
          </span>
          {task.explain && (
            <span className="mt-1.5 block text-[13.5px] leading-snug text-soft">{task.explain.short}</span>
          )}
        </span>
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
          className={`mt-1.5 shrink-0 text-faint transition-transform ${open ? "rotate-90" : ""}`}
        >
          <path d="M9 5l7 7-7 7" />
        </svg>
      </button>
      {open && task.explain && (
        <div className="mt-3 rounded-[16px] bg-primary-faint p-4">
          <p className="flex items-center gap-2 text-[13px] font-bold tracking-tight text-primary">
            <KiFigurMini />
            So läuft diese Aufgabe
          </p>
          <ol className="mt-2.5 flex flex-col gap-1.5">
            {task.explain.steps.map((step, i) => {
              const area = task.areas[i];
              return (
                <li key={i} className="flex items-center gap-2.5 text-[14px]">
                  <span className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full bg-white text-[12px] font-bold text-primary" style={{ width: 22, height: 22 }}>
                    {i + 1}
                  </span>
                  {area ? <AreaTag icon={area.icon} label={step} done={area.done} size="sm" /> : <span>{step}</span>}
                </li>
              );
            })}
          </ol>
          {task.explain.note && (
            <p className="mt-3 text-[13.5px] leading-snug text-ink">
              <span className="font-bold">Worauf achten: </span>
              {task.explain.note}
            </p>
          )}
          <p className="mt-2 text-[12.5px] font-medium text-soft">
            Hake jeden Bereich ab, sobald er fertig ist — ein Foto dazu, wenn etwas auffällt.
          </p>
        </div>
      )}
      {open && (
        <ul className="mt-2 flex flex-col">
          {task.areas.map((area) => (
            <AreaRow key={area.id} task={task} area={area} onChanged={onChanged} />
          ))}
        </ul>
      )}
    </article>
  );
}

/**
 * Aufgaben des Tages für den eingeloggten Nutzer: offene Aufgaben als
 * Karten mit Bereichs-Checkliste, erledigte darunter in „Erledigt" —
 * mit Tages-Fortschritt oben.
 */
export default function TasksView({
  heading = true,
  action,
}: {
  heading?: boolean;
  /** Ruhige Aktionszeile unter dem Gesamt-Fortschritt (z. B. „+ Neu"). */
  action?: ReactNode;
}) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loaded, setLoaded] = useState(false);
  // Erledigte Aufgaben sind eingeklappt (sauberer Überblick) —
  // per Tipp auf die Zeile klappen sie auf.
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
  const totalAreas = relevant.filter((t) => t.date === today).reduce((s, t) => s + t.areas.length, 0);
  const doneAreas = relevant.filter((t) => t.date === today).reduce((s, t) => s + t.areas.filter((a) => a.done).length, 0);

  if (!loaded) return null;
  if (relevant.length === 0) {
    // Ohne Aufgaben bleibt die Aktionszeile erreichbar (Anlegen).
    if (!action && !heading) return null;
    return (
      <section className="mt-10">
        {heading && <h3 className="text-section font-bold tracking-tight">Aufgaben</h3>}
        {action}
        <EmptyState title="Alles geschafft!" sub="Keine offenen Aufgaben — starke Arbeit." />
      </section>
    );
  }

  return (
    <section className="mt-10">
      {heading && <h3 className="text-section font-bold tracking-tight">Aufgaben</h3>}
      {totalAreas > 0 && (
        <div className="mt-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-medium text-soft">
              {doneAreas}/{totalAreas} Bereiche
            </p>
            <p className="text-sm font-bold tabular-nums">{totalAreas ? Math.round((doneAreas / totalAreas) * 100) : 0} %</p>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-fill">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${totalAreas ? (doneAreas / totalAreas) * 100 : 0}%` }}
            />
          </div>
        </div>
      )}
      {action}
      {open.length > 0 && (
        <div className="mt-4 flex flex-col gap-3">
          {open.map((t, i) => (
            <TaskCard key={t.id} task={t} onChanged={load} defaultOpen={i === 0 && open.length <= 2} />
          ))}
        </div>
      )}
      {done.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setDoneOpen((v) => !v)}
            aria-expanded={doneOpen}
            className="mt-7 flex w-full items-center gap-2 text-left text-base font-semibold tracking-tight text-soft transition hover:text-ink"
          >
            Erledigt
            <span className="rounded-full bg-fill px-2 py-0.5 text-[12px] font-bold tabular-nums text-ink">{done.length}</span>
            <svg
              width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden
              className={`ml-auto shrink-0 transition-transform ${doneOpen ? "rotate-90" : ""}`}
            >
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
          {doneOpen && (
            <div className="mt-3 flex flex-col gap-3 opacity-75">
              {done.map((t) => (
                <TaskCard key={t.id} task={t} onChanged={load} />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
