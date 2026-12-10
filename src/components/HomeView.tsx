"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  formatDuration,
  netMs,
  taskProgress,
  type FestagDecision,
  type ScheduleEntry,
  type Shift,
  type Task,
  type UserRole,
} from "@/lib/types";
import { captureSource } from "@/lib/source";
import { taskIconColor } from "@/lib/taskicons";
import EmployerToday from "./EmployerToday";

export type HomeSection = "tasks" | "absences" | "materials" | "forms" | "more";

function todayStr(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}
function greeting(): string {
  const h = new Date().getHours();
  if (h < 11) return "Guten Morgen";
  if (h < 18) return "Guten Tag";
  return "Guten Abend";
}
/** „14:07 h" — Stunden:Minuten wie auf dem Stundenzettel. */
function fmtHM(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60000));
  return `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")} h`;
}
function plannedMinutes(e: ScheduleEntry): number | null {
  if (!e.endTime) return null;
  const [sh, sm] = e.startTime.split(":").map(Number);
  const [eh, em] = e.endTime.split(":").map(Number);
  let diff = eh * 60 + em - (sh * 60 + sm);
  if (diff <= 0) diff += 24 * 60; // über Mitternacht
  return diff;
}
function windowLabel(e: ScheduleEntry): string {
  const mins = plannedMinutes(e);
  const dur = mins ? ` · ${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, "0")} h` : "";
  return `${e.startTime} → ${e.endTime || "…"} Uhr${dur}`;
}
function initials(name: string): string {
  return name.split(" ").map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
}

/** Großer Fortschritts-Ring der Stundenzettel-Karte (Primärfarbe). */
function BigRing({ frac, pct }: { frac: number; pct: number | null }) {
  const size = 108;
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="text-primary">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#ffffff" strokeOpacity="0.65" strokeWidth="9" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0, frac)))}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset .5s cubic-bezier(.22,1,.36,1)" }}
        />
      </svg>
      <span className="absolute text-[19px] font-bold tabular-nums tracking-tight text-primary">
        {pct !== null ? `${pct} %` : "—"}
      </span>
    </span>
  );
}

const QUICK_ICONS: Record<string, ReactNode> = {
  absences: (
    <>
      <path d="M12 21c-4-3.2-7.5-6.6-7.5-10.4C4.5 7 6.9 5 9.3 5c1.1 0 2.1.4 2.7 1.1C12.6 5.4 13.6 5 14.7 5c2.4 0 4.8 2 4.8 5.6 0 1.5-.5 3-1.4 4.4" />
      <path d="M12 21c.6-2.9.6-6.5-.5-10M12 13c1.8-.6 3.4-1.9 4.2-3.7M12 10.5C10.4 9.9 9.2 8.7 8.6 7" />
    </>
  ),
  materials: (
    <>
      <path d="M4 8.5L12 4l8 4.5v7L12 20l-8-4.5z" />
      <path d="M4 8.5L12 13l8-4.5M12 13v7" />
    </>
  ),
  tasks: (
    <>
      <rect x="5" y="4" width="14" height="17" rx="2.5" />
      <path d="M9 4.5V3h6v1.5M9 13l2.2 2.2L15.5 11M9 18h6" />
    </>
  ),
  forms: (
    <>
      <path d="M6 3.5h8L19 8.5v12H6z" />
      <path d="M13.5 3.5v5.5H19M9.5 12.5l1.8 1.8 3.4-3.8" />
    </>
  ),
};

function QuickIcon({ icon, size = 22 }: { icon: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {icon}
    </svg>
  );
}

/**
 * Home (Bündel 3, Pland-Aufbau in Schiftas Farb-System):
 * Begrüßung mit Avatar + Einstellungen, getönte Stundenzettel-Karte
 * mit Fortschritts-Ring (Ist/Soll des Monats), „Heutige Aufgaben" mit
 * Kategorie + Objekt + Zeitfenster + großem Start-Knopf (Primär),
 * Schnellzugriffe als farbige Kachel-Zeilen mit offenen Zählern.
 * Admins sehen darunter ihre Betreiber-Heute-Ansicht im selben Aufbau.
 */
export default function HomeView({
  userName,
  userAvatarUrl,
  userRole,
  shifts,
  onStartShift,
  onGoTimesheet,
  onGoTeam,
  onNavigate,
}: {
  userName: string;
  userAvatarUrl?: string;
  userRole: UserRole;
  shifts: Shift[];
  onStartShift: (label?: string) => Promise<void> | void;
  onGoTimesheet: () => void;
  onGoTeam?: () => void;
  onNavigate: (section: HomeSection) => void;
}) {
  const [plan, setPlan] = useState<ScheduleEntry[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [festag, setFestag] = useState<{ mode: "demo" | "live"; decisions: FestagDecision[] } | null>(null);
  const [company, setCompany] = useState<{ name: string } | null | undefined>(undefined);
  const [counts, setCounts] = useState({ absences: 0, materials: 0, forms: 0 });
  const [joinCode, setJoinCode] = useState("");
  const [joinState, setJoinState] = useState<"idle" | "busy" | "error">("idle");
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/schedule", { cache: "no-store" }).catch(() => null);
      if (res?.ok) setPlan((await res.json()).entries || []);
    })();
    void (async () => {
      const res = await fetch("/api/tasks", { cache: "no-store" }).catch(() => null);
      if (res?.ok) setTasks((await res.json()).tasks || []);
    })();
    void (async () => {
      const res = await fetch("/api/festag/decisions", { cache: "no-store" }).catch(() => null);
      if (res?.ok) setFestag(await res.json());
    })();
    void (async () => {
      const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
      if (res?.ok) setCompany((await res.json()).company || null);
    })();
    // Offene Zähler für die Schnellzugriffe (je Rolle die passende Sicht:
    // die APIs liefern Admins alles, Mitgliedern nur ihre eigenen).
    void (async () => {
      const [abs, mat, frm] = await Promise.all([
        fetch("/api/absences", { cache: "no-store" }).catch(() => null),
        fetch("/api/materials", { cache: "no-store" }).catch(() => null),
        fetch("/api/forms", { cache: "no-store" }).catch(() => null),
      ]);
      const next = { absences: 0, materials: 0, forms: 0 };
      if (abs?.ok) {
        const d = await abs.json();
        next.absences = (d.absences || []).filter((a: { status: string }) => a.status === "beantragt").length;
      }
      if (mat?.ok) {
        const d = await mat.json();
        next.materials = (d.orders || []).filter((o: { status: string }) => o.status === "offen").length;
      }
      if (frm?.ok) {
        const d = await frm.json();
        next.forms =
          d.me?.role === "lead"
            ? (d.submissions || []).length
            : (d.templates || []).filter((t: { active: boolean }) => t.active).length;
      }
      setCounts(next);
    })();
  }, []);

  async function joinCompany() {
    if (!joinCode.trim()) return;
    setJoinState("busy");
    const res = await fetch("/api/company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "join", code: joinCode, source: captureSource() }),
    }).catch(() => null);
    if (res?.ok) {
      window.location.reload();
    } else {
      setJoinState("error");
    }
  }

  const firstName = userName.split(" ")[0] || userName;
  const today = todayStr();
  const monthPrefix = today.slice(0, 7);
  const isLead = userRole === "lead";

  // Stundenzettel des Monats: Ist (netto gestempelt) gegen Soll (geplant).
  const monthIstMs = useMemo(
    () =>
      shifts
        .filter((s) => todayStr(new Date(s.startAt)).startsWith(monthPrefix))
        .reduce((sum, s) => sum + netMs(s), 0),
    [shifts, monthPrefix],
  );
  const monthSollMs = useMemo(
    () =>
      plan
        .filter((e) => e.date.startsWith(monthPrefix))
        .reduce((sum, e) => sum + (plannedMinutes(e) || 0), 0) * 60000,
    [plan, monthPrefix],
  );
  const ringPct = monthSollMs > 0 ? Math.round((monthIstMs / monthSollMs) * 100) : null;

  const active = shifts.find((s) => s.status === "running" || s.status === "paused");
  const todaysTasks = useMemo(
    () => tasks.filter((t) => t.date === today).sort((a, b) => Number(taskProgress(a).complete) - Number(taskProgress(b).complete)),
    [tasks, today],
  );
  const todaysEntries = useMemo(
    () => plan.filter((e) => e.date === today).sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [plan, today],
  );
  // Einsätze ohne Aufgabe (und keine Plan-Einsätze — die haben ihre Aufgabe).
  const bareEntries = todaysEntries.filter(
    (e) => !e.planId && !todaysTasks.some((t) => t.title === e.title),
  );
  const tasksDone = todaysTasks.filter((t) => taskProgress(t).complete).length;
  const tasksTotal = todaysTasks.length + bareEntries.length;
  const tasksDoneTotal = tasksDone;

  function entryFor(task: Task): ScheduleEntry | undefined {
    return todaysEntries.find(
      (e) => (task.planId && e.planId === task.planId) || e.title === task.title,
    );
  }

  async function startFor(label: string) {
    setBusy(true);
    await onStartShift(label);
    setBusy(false);
  }

  const quickRows: {
    id: HomeSection;
    title: string;
    sub: string;
    icon: ReactNode;
    tile: string;
    color: string;
    count: number;
    countLabel: string;
  }[] = [
    {
      id: "absences",
      title: "Abwesenheit",
      sub: "Abwesenheiten einreichen und einsehen",
      icon: QUICK_ICONS.absences,
      tile: "bg-secondary-soft",
      color: "text-secondary",
      count: counts.absences,
      countLabel: isLead ? "offene Anträge" : "offene Anträge von dir",
    },
    {
      id: "materials",
      title: "Materialbestellung",
      sub: "Bestellungen einreichen und einsehen",
      icon: QUICK_ICONS.materials,
      tile: "bg-primary-faint",
      color: "text-primary",
      count: counts.materials,
      countLabel: "offen",
    },
    {
      id: "tasks",
      title: "Aufgaben",
      sub: "Aufgaben erstellen und verwalten",
      icon: QUICK_ICONS.tasks,
      tile: "bg-primary-faint",
      color: "text-primary",
      count: todaysTasks.filter((t) => !taskProgress(t).complete).length,
      countLabel: "heute offen",
    },
    {
      id: "forms",
      title: "Formulare",
      sub: "Formulare ausfüllen und ansehen",
      icon: QUICK_ICONS.forms,
      tile: "bg-secondary-soft",
      color: "text-secondary",
      count: counts.forms,
      countLabel: isLead ? "Einreichungen" : "verfügbar",
    },
  ];

  return (
    <div>
      {/* ── Kopf: Avatar + Begrüßung + Einstellungen ─────────────────── */}
      <div className="flex items-center gap-3.5">
        {userAvatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={userAvatarUrl} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover ring-1 ring-line" />
        ) : (
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-faint text-[15px] font-bold text-primary">
            {initials(userName)}
          </span>
        )}
        <h2 className="min-w-0 flex-1 truncate text-title font-bold leading-[1.08] tracking-tight">
          {greeting()}, {firstName} <span aria-hidden>👋</span>
        </h2>
        <button
          onClick={() => onNavigate("more")}
          aria-label="Einstellungen und mehr"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-soft transition hover:bg-fill hover:text-ink"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="3.2" />
            <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.51 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.24.6.86 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1z" />
          </svg>
        </button>
      </div>

      {/* ── Stundenzettel-Karte (getönt, Ring in Primär) ─────────────── */}
      <button
        onClick={onGoTimesheet}
        className="mt-6 flex w-full items-center gap-5 rounded-card bg-primary-soft p-5 text-left transition hover:brightness-[0.99]"
        aria-label="Zum Stundenzettel"
      >
        <BigRing frac={monthSollMs > 0 ? monthIstMs / monthSollMs : 0} pct={ringPct} />
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-medium text-soft">Dein Stundenzettel</span>
          <span className="mt-1 block text-[34px] font-bold leading-none tabular-nums tracking-tight">{fmtHM(monthIstMs)}</span>
          <span className="mt-1.5 block text-[15px] tabular-nums text-soft">
            {monthSollMs > 0 ? `/ ${fmtHM(monthSollMs)}` : "diesen Monat"}
          </span>
        </span>
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-primary shadow-sm">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </span>
      </button>

      {/* ── Laufende Session / Pause ─────────────────────────────────── */}
      {active && (
        <button
          onClick={onGoTimesheet}
          className={`mt-4 flex w-full items-center gap-3.5 rounded-card p-4 text-left ring-1 transition ${
            active.status === "paused" ? "bg-pause/10 ring-pause/40" : "bg-white ring-line hover:ring-primary/40"
          }`}
        >
          <span className={`h-3 w-3 shrink-0 rounded-full ${active.status === "paused" ? "bg-pause" : "animate-pulse bg-live"}`} aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[16px] font-semibold tracking-tight">
              {active.status === "paused" ? "Pause läuft" : "Session läuft"}
              {active.label ? ` · ${active.label}` : ""}
            </span>
            <span className="block text-[13px] text-soft">
              seit {timeLabel(active.startAt)} Uhr · bisher {formatDuration(netMs(active))}
            </span>
          </span>
          <span className="shrink-0 text-sm font-semibold text-primary">Öffnen →</span>
        </button>
      )}

      {/* ── Heutige Aufgaben ─────────────────────────────────────────── */}
      <div className="mt-10 flex items-baseline justify-between gap-3">
        <h3 className="text-section font-bold tracking-tight">Heutige Aufgaben</h3>
        {tasksTotal > 0 && (
          <span className="flex items-center gap-2.5 text-sm tabular-nums text-soft">
            {tasksDoneTotal}/{tasksTotal}
            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-fill">
              <span
                className="block h-full rounded-full bg-primary transition-all"
                style={{ width: `${tasksTotal ? (tasksDoneTotal / tasksTotal) * 100 : 0}%` }}
              />
            </span>
          </span>
        )}
      </div>

      <div className="mt-4 flex flex-col gap-3">
        {todaysTasks.map((t) => {
          const progress = taskProgress(t);
          const entry = entryFor(t);
          const objectName = t.siteName || t.title;
          const category = t.planId ? "Reinigung · Putzplan" : "Aufgabe";
          const categoryColor = t.planId ? "#7763b4" : taskIconColor(t.areas[0]?.icon || "standard");
          const isRunningHere = Boolean(active && active.label && (active.label === objectName || active.label === t.title));
          return (
            <article key={t.id} className="flex items-center gap-4 rounded-card bg-white px-5 py-4 ring-1 ring-line">
              <button onClick={() => onNavigate("tasks")} className="min-w-0 flex-1 text-left" aria-label={`Aufgabe ${objectName} öffnen`}>
                <span className="flex items-center gap-2 text-[13px] font-semibold" style={{ color: categoryColor }}>
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: categoryColor }} aria-hidden />
                  {category}
                  {progress.total > 0 && <span className="font-medium text-faint">· {progress.done}/{progress.total} Bereiche</span>}
                </span>
                <span className="mt-1 block truncate text-[19px] font-bold leading-[1.2] tracking-tight">{objectName}</span>
                <span className="mt-0.5 block text-[13px] tabular-nums text-faint">
                  {entry ? windowLabel(entry) : t.dueTime ? `bis ${t.dueTime} Uhr` : "Heute"}
                  {t.siteName && t.title !== t.siteName ? ` · ${t.title}` : ""}
                </span>
              </button>
              {progress.complete ? (
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-live/15 text-live" aria-label="Erledigt">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M4 12.5l5 5L20 6.5" />
                  </svg>
                </span>
              ) : isRunningHere ? (
                <button
                  onClick={onGoTimesheet}
                  aria-label="Zur laufenden Session"
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-live text-white transition hover:bg-live/80"
                >
                  <span className="h-3 w-3 animate-pulse rounded-full bg-white" aria-hidden />
                </button>
              ) : (
                <button
                  onClick={() => void startFor(t.siteName || t.title)}
                  disabled={busy || Boolean(active)}
                  aria-label={`Schicht für ${objectName} starten`}
                  className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary text-white shadow-pop transition hover:bg-primary/80 disabled:opacity-40"
                >
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                    <path d="M8 5.5v13l11-6.5z" />
                  </svg>
                </button>
              )}
            </article>
          );
        })}

        {bareEntries.map((e) => (
          <article key={e.id} className="flex items-center gap-4 rounded-card bg-white px-5 py-4 ring-1 ring-line">
            <div className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-[13px] font-semibold text-primary">
                <span className="h-2 w-2 rounded-full bg-primary" aria-hidden />
                Einsatz{e.assignedBy ? " · vom Admin geplant" : ""}
              </span>
              <span className="mt-1 block truncate text-[19px] font-bold leading-[1.2] tracking-tight">{e.label || e.title}</span>
              <span className="mt-0.5 block text-[13px] tabular-nums text-faint">
                {windowLabel(e)}
                {e.label && e.title !== e.label ? ` · ${e.title}` : ""}
              </span>
            </div>
            <button
              onClick={() => void startFor(e.label || e.title)}
              disabled={busy || Boolean(active)}
              aria-label={`Schicht für ${e.label || e.title} starten`}
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary text-white shadow-pop transition hover:bg-primary/80 disabled:opacity-40"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <path d="M8 5.5v13l11-6.5z" />
              </svg>
            </button>
          </article>
        ))}

        {tasksTotal === 0 && (
          <p className="py-2 text-[15px] text-faint">
            Für heute ist nichts geplant. Neue Einsätze legt dein Admin an — oder du erstellst dir unter
            „Aufgaben" selbst eine.
          </p>
        )}
      </div>

      {/* ── Schnellzugriffe ──────────────────────────────────────────── */}
      <h3 className="mt-10 text-section font-bold tracking-tight">Schnellzugriffe</h3>
      <ul className="mt-2 flex flex-col">
        {quickRows.map((row, i) => (
          <li key={row.id} className={i > 0 ? "border-t border-divider" : ""}>
            <button onClick={() => onNavigate(row.id)} className="flex w-full items-center gap-4 py-3.5 text-left transition hover:opacity-75">
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${row.tile} ${row.color}`}>
                <QuickIcon icon={row.icon} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-semibold tracking-tight">{row.title}</span>
                <span className="block truncate text-[13px] text-faint">{row.sub}</span>
              </span>
              {row.count > 0 && (
                <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-[12px] font-bold tabular-nums text-white">
                  {row.count}
                </span>
              )}
              <span className="shrink-0 text-line" aria-hidden>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 5l7 7-7 7" />
                </svg>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {/* ── Firmen-Beitritt, solange keine Firma zugeordnet ist ─────── */}
      {company === null && (
        <section className="mt-10 rounded-card p-5 ring-1 ring-line">
          <h3 className="text-section font-bold tracking-tight">
            {isLead ? "Deine Firma" : "Einer Firma beitreten"}
          </h3>
          {isLead ? (
            <p className="mt-2 text-[15px] leading-[1.5] text-soft">
              Lege im Team-Bereich deine Firma an — danach kannst du deine Leute per Code einladen und ihnen
              Einsätze und Aufgaben geben.
            </p>
          ) : (
            <>
              <p className="mt-2 text-[15px] leading-[1.5] text-soft">
                Dein Admin hat einen Einladungs-Code für dich. Damit siehst du deine Einsätze und Aufgaben.
              </p>
              <div className="mt-4 flex gap-2">
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Code, z. B. K7P2QX"
                  autoCapitalize="characters"
                  className="min-w-0 flex-1 rounded-2xl bg-fill px-4 py-3 text-base uppercase outline-none placeholder:normal-case placeholder:text-faint focus:ring-2 focus:ring-primary/60"
                  aria-label="Einladungs-Code"
                />
                <button
                  onClick={joinCompany}
                  disabled={joinState === "busy" || !joinCode.trim()}
                  className="shrink-0 rounded-full bg-primary px-5 py-3 text-base font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
                >
                  Beitreten
                </button>
              </div>
              {joinState === "error" && (
                <p className="mt-2 text-[13px] text-danger">Dieser Code gehört zu keiner Firma.</p>
              )}
            </>
          )}
        </section>
      )}

      {/* ── Admin: Betreiber-Heute im selben Aufbau ──────────────────── */}
      {isLead && <EmployerToday onGoTeam={onGoTeam} />}

      {/* ── Festag-Entscheidungen ────────────────────────────────────── */}
      {festag && festag.decisions.length > 0 && (
        <section className="mt-10">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-section font-bold tracking-tight">Entscheidungen aus Festag</h3>
            {festag.mode === "demo" && (
              <span className="shrink-0 rounded-full bg-fill px-2.5 py-1 text-[11px] font-semibold text-soft">
                Demo — Live-Anbindung folgt
              </span>
            )}
          </div>
          <div className="mt-3 flex flex-col gap-3">
            {festag.decisions.map((d) => (
              <article key={d.id} className="rounded-card px-5 py-4 ring-1 ring-line">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold tracking-tight">{d.title}</span>
                  {d.dueLabel && (
                    <span className="shrink-0 rounded-full bg-danger/10 px-2.5 py-1 text-[11px] font-semibold text-danger">
                      {d.dueLabel}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-soft">
                  {d.project}
                  {d.context ? ` · ${d.context}` : ""}
                </p>
                <a
                  href={d.url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex rounded-full bg-primary px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-primary/80"
                >
                  In Festag entscheiden
                </a>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
