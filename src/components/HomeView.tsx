"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  breakMsTotal,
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
import AreaTag from "./AreaTag";
import LiveDot from "./LiveDot";
import { taskIconColor } from "@/lib/taskicons";
import EmployerToday from "./EmployerToday";
import CompanySetupSheet from "./CompanySetupSheet";
import Avatar from "./Avatar";
import { SiteCircle, SitePin, siteByName } from "./SiteMark";
import type { SiteRecord } from "@/lib/sites";
import KiFigur from "./KiFigur";
import DailyReportButton from "./DailyReportButton";
import Logo from "./Logo";
import { EmptyState } from "./UiStates";

type ProjectPerson = {
  name: string;
  email: string;
  avatarUrl?: string;
  memberRole?: string;
  isOwner: boolean;
  live?: boolean;
  site?: string;
};
type ProjectRowData = {
  key: string;
  name: string;
  startTime?: string;
  members: ProjectPerson[];
  connectors: { id: string; label: string }[];
};
type ProjectsData = {
  projects: ProjectRowData[];
  isAdmin: boolean;
  connectors?: { id: string; label: string }[];
  company: { name: string; industry?: string } | null;
  team: ProjectPerson[];
};

export type HomeSection =
  | "tasks"
  | "absences"
  | "materials"
  | "forms"
  | "documents"
  | "devices"
  | "contracts"
  | "invoices"
  | "walk"
  | "inspections"
  | "fortschritt"
  | "assign"
  | "more"
  | "settings";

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

/** Großer Fortschritts-Ring der Stundenzettel-Karte (Primärfarbe). */
function BigRing({ frac, pct, small = false }: { frac: number; pct: number | null; small?: boolean }) {
  const size = small ? 52 : 120;
  const r = (size - 11) / 2;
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
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0, frac)))}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: "stroke-dashoffset .5s cubic-bezier(.22,1,.36,1)" }}
        />
      </svg>
      <span
        className="absolute px-1 text-center font-bold leading-none tabular-nums tracking-tight text-primary"
        style={{ fontSize: small ? 11 : 19 }}
      >
        {pct !== null ? `${pct} %` : "läuft"}
      </span>
    </span>
  );
}

/**
 * Schnellzugriff-Icons (Bündel 10): einheitlicher Marken-Icon-Stil —
 * gefüllte Formen (currentColor) statt dünner Strich-Icons, eine
 * Silhouetten-Sprache (rund, voll, 24er-Raster) auf den Weich-Kacheln.
 */
const QUICK_ICONS: Record<string, ReactNode> = {
  absences: (
    <path d="M20.9 3.1c-.1-.6-.6-1-1.2-1C14.3 2.4 9.4 5.6 6.3 10.4 4.6 13 3.5 16 3.1 19.1c-.1.6.4 1.1 1 1.1 3.1-.3 6.1-1.4 8.7-3.1 4.8-3.2 8-8 8.3-13.4 0-.2-.1-.4-.2-.6ZM7 17.5c.7-3.4 2.6-6.6 5.3-9 .3-.3.8-.3 1.1 0 .3.3.3.8 0 1.1-2.4 2.1-4.1 5-4.8 8-.1.4-.5.7-.9.6-.4-.1-.7-.4-.7-.7Z" />
  ),
  materials: (
    <>
      <path d="M12 2.7 3.6 7.1v9.8L12 21.3l8.4-4.4V7.1L12 2.7Zm0 2.3 5.9 3.1L12 11.2 6.1 8.1 12 5Z" />
      <path d="M5.3 9.4 11 12.4v6.5l-5.7-3V9.4Zm13.4 0v6.5l-5.7 3v-6.5l5.7-3Z" opacity=".55" />
    </>
  ),
  tasks: (
    <path d="M9 3.5h6a1 1 0 0 1 1 1V5h2A2.5 2.5 0 0 1 20.5 7.5v11A2.5 2.5 0 0 1 18 21H6a2.5 2.5 0 0 1-2.5-2.5v-11A2.5 2.5 0 0 1 6 5h2v-.5a1 1 0 0 1 1-1Zm6.9 7.2a1 1 0 0 0-1.4-1.4l-3.7 3.7-1.3-1.3a1 1 0 1 0-1.4 1.4l2 2a1 1 0 0 0 1.4 0l4.4-4.4Z" />
  ),
  forms: (
    <path d="M13.5 3H7A2.5 2.5 0 0 0 4.5 5.5v13A2.5 2.5 0 0 0 7 21h10a2.5 2.5 0 0 0 2.5-2.5V9.5L13.5 3Zm4.2 8H14a1 1 0 0 1-1-1V6.3L17.7 11ZM9 13.2h6a1 1 0 1 1 0 2H9a1 1 0 1 1 0-2Zm0 3.6h4a1 1 0 1 1 0 2H9a1 1 0 1 1 0-2Z" />
  ),
  documents: (
    <path d="M13.5 3H7A2.5 2.5 0 0 0 4.5 5.5v13A2.5 2.5 0 0 0 7 21h10a2.5 2.5 0 0 0 2.5-2.5V9.5L13.5 3Zm4.2 8H14a1 1 0 0 1-1-1V6.3L17.7 11Z" />
  ),
  devices: (
    <path d="M7 2.5h10A1.5 1.5 0 0 1 18.5 4v16A1.5 1.5 0 0 1 17 21.5H7A1.5 1.5 0 0 1 5.5 20V4A1.5 1.5 0 0 1 7 2.5Zm5 16.7a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2Z" />
  ),
  contracts: (
    <path d="M6.5 3h7L19 8.5V20a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 20V4.5A1.5 1.5 0 0 1 6.5 3Zm5.5 1.8V10h5.2L12 4.8ZM8.5 13.2h7a1 1 0 1 1 0 2h-7a1 1 0 1 1 0-2Zm0 3.6h4.5a1 1 0 1 1 0 2H8.5a1 1 0 1 1 0-2Z" />
  ),
  invoices: (
    <path d="M6 2.8h12a.7.7 0 0 1 .7.7v17.2a.5.5 0 0 1-.8.4L15.5 19.4l-2.3 1.7a.6.6 0 0 1-.7 0l-2.4-1.7-2.3 1.7a.5.5 0 0 1-.8-.4V3.5a.7.7 0 0 1 .7-.7H6Zm2.8 4.4h6.4a1 1 0 1 1 0 2H8.8a1 1 0 1 1 0-2Zm0 3.6h6.4a1 1 0 1 1 0 2H8.8a1 1 0 1 1 0-2Z" />
  ),
  walk: (
    <path d="M12 21.7S5.3 15.9 5.3 10.6a6.7 6.7 0 1 1 13.4 0c0 5.3-6.7 11.1-6.7 11.1Zm0-9a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6Z" />
  ),
  inspections: (
    <path d="M9 3.5h6a1 1 0 0 1 1 1V5h1.5A2.5 2.5 0 0 1 20 7.5v11A2.5 2.5 0 0 1 17.5 21h-11A2.5 2.5 0 0 1 4 18.5v-11A2.5 2.5 0 0 1 6.5 5H8v-.5a1 1 0 0 1 1-1Zm6.4 7a1 1 0 0 0-1.4-1.4l-3.5 3.5-1.4-1.4a1 1 0 1 0-1.4 1.4l2.1 2.1a1 1 0 0 0 1.4 0l4.2-4.2Z" />
  ),
};

function QuickIcon({ icon, size = 22 }: { icon: ReactNode; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      {icon}
    </svg>
  );
}

/**
 * Home (Bündel 3, Pland-Aufbau in Schiftas Farb-System):
 * Begrüßung (groß, Name darunter — ohne Bild), getönte Stundenzettel-Karte
 * mit Fortschritts-Ring (Ist/Soll des Monats), „Heutige Aufgaben" mit
 * Kategorie + Objekt + Zeitfenster + großem Start-Knopf (Primär),
 * Schnellzugriffe als farbige Kachel-Zeilen mit offenen Zählern.
 * Admins sehen darunter ihre Betreiber-Heute-Ansicht im selben Aufbau.
 */
export default function HomeView({
  userName,
  userEmail,
  userRole,
  shifts,
  onStartShift,
  onGoTimesheet,
  onGoTeam,
  onNavigate,
}: {
  userName: string;
  userEmail?: string;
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
  // Dynamische Begrüßung aus dem Backend (echte Daten, /api/greeting)
  // und die Teilnehmer-Reihen (Projekte von heute, /api/projects/today).
  const [greetingText, setGreetingText] = useState<string | null>(null);
  // IRIS schreibt beim App-Start einmal „Los" an der Begrüßung
  // (spell des Originals, Stefan 11.12.2026) — danach Ruhe-Zustand.
  // Nur einmal je Browser-Sitzung, nicht bei jedem Screen-Wechsel.
  const [greetSpell, setGreetSpell] = useState<string | null>(null);
  useEffect(() => {
    let t1 = 0;
    let t2 = 0;
    try {
      if (sessionStorage.getItem("schifta:iris-greeted") === "1") return;
      sessionStorage.setItem("schifta:iris-greeted", "1");
    } catch { /* ohne Storage läuft es bei jedem Start — auch okay */ }
    t1 = window.setTimeout(() => setGreetSpell("Los"), 500);
    t2 = window.setTimeout(() => setGreetSpell(null), 2900);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, []);
  // Spiel-Karte (Gamification): Level + Coins kompakt auf der Home.
  const [gameInfo, setGameInfo] = useState<{
    balance: number;
    level: number;
    levelName: string;
    progress: number;
    toGo: number;
    nextName: string | null;
  } | null>(null);
  const [projectsData, setProjectsData] = useState<ProjectsData | null>(null);
  const [sites, setSites] = useState<SiteRecord[]>([]);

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
    void (async () => {
      const res = await fetch("/api/game/me", { cache: "no-store" }).catch(() => null);
      if (res?.ok) {
        const d = await res.json();
        setGameInfo({
          balance: d.balance || 0,
          level: d.level?.level || 1,
          levelName: d.level?.name || "Neuling",
          progress: d.level?.progress ?? 0,
          toGo: d.level?.toGo ?? 0,
          nextName: d.level?.nextName || null,
        });
      }
    })();
    void (async () => {
      const res = await fetch("/api/greeting", { cache: "no-store" }).catch(() => null);
      if (res?.ok) {
        const d = await res.json();
        if (d.text) setGreetingText(d.text as string);
      }
    })();
    void (async () => {
      const res = await fetch("/api/projects/today", { cache: "no-store" }).catch(() => null);
      if (res?.ok) setProjectsData((await res.json()) as ProjectsData);
    })();
    void (async () => {
      const res = await fetch("/api/sites", { cache: "no-store" }).catch(() => null);
      if (res?.ok) setSites(((await res.json()).sites || []) as SiteRecord[]);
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

  const today = todayStr();
  const monthPrefix = today.slice(0, 7);
  const isLead = userRole === "lead";

  // Stundenzettel des Monats: Ist (netto gestartet) gegen Soll (geplant).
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
  const monthBreakMs = useMemo(
    () =>
      shifts
        .filter((s) => todayStr(new Date(s.startAt)).startsWith(monthPrefix))
        .reduce((sum, s) => sum + breakMsTotal(s), 0),
    [shifts, monthPrefix],
  );
  const monthName = new Date().toLocaleDateString("de-DE", { month: "long" });

  const active = shifts.find((s) => s.status === "running" || s.status === "paused");
  const [setupMode, setSetupMode] = useState<"create" | "join" | null>(null);
  // Eigene Schicht heute (für die Admin-Startseiten-Regel 11.12.2026).
  const todayLocal = new Date().toDateString();
  const hasOwnShiftToday = shifts.some((s) => new Date(s.startAt).toDateString() === todayLocal);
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

  // ── Hero-Aufgabe (Ansage Stefan, 11.12.2026): Die aktuelle Aufgabe
  // groß und weit oben — die laufende Schicht zuerst, sonst die
  // oberste offene Aufgabe / der oberste Einsatz von heute. Die
  // Liste darunter zeigt den Rest (kein Eintrag doppelt). ───────────
  const heroTask = !active ? todaysTasks.find((t) => !taskProgress(t).complete) : undefined;
  const heroEntry = !active && !heroTask ? bareEntries[0] : undefined;
  const listTasks = heroTask ? todaysTasks.filter((t) => t.id !== heroTask.id) : todaysTasks;
  const listEntries = heroEntry ? bareEntries.filter((e) => e.id !== heroEntry.id) : bareEntries;
  const listTotal = listTasks.length + listEntries.length;

  // ── Teilnehmer-Reihen: Projekte von heute aus dem Backend; ohne
  // Projekt-Kontext das Firmen-Team als eine Reihe. ──────────────────
  const teamRows: ProjectRowData[] = projectsData
    ? projectsData.projects.length > 0
      ? projectsData.projects
      : projectsData.team.length > 0 && projectsData.company
        ? [
            {
              key: "team",
              name: projectsData.company.name,
              members: projectsData.team,
              connectors: projectsData.connectors || [],
            },
          ]
        : []
    : [];

  const quickRows: {
    id: HomeSection;
    title: string;
    icon: ReactNode;
    tile: string;
    color: string;
    count: number;
  }[] = [
    {
      id: "absences",
      title: "Abwesenheit",
      icon: QUICK_ICONS.absences,
      tile: "bg-secondary-soft",
      color: "text-secondary",
      count: counts.absences,
    },
    {
      id: "materials",
      title: "Materialbestellung",
      icon: QUICK_ICONS.materials,
      tile: "bg-primary-faint",
      color: "text-primary",
      count: counts.materials,
    },
    {
      id: "tasks",
      title: "Aufgaben",
      icon: QUICK_ICONS.tasks,
      tile: "bg-primary-faint",
      color: "text-primary",
      count: todaysTasks.filter((t) => !taskProgress(t).complete).length,
    },
    {
      id: "forms",
      title: "Formulare",
      icon: QUICK_ICONS.forms,
      tile: "bg-secondary-soft",
      color: "text-secondary",
      count: counts.forms,
    },
    {
      id: "documents",
      title: "Dokumente",
      icon: QUICK_ICONS.documents,
      tile: "bg-primary-faint",
      color: "text-primary",
      count: 0,
    },
    {
      id: "devices",
      title: "Geräte",
      icon: QUICK_ICONS.devices,
      tile: "bg-secondary-soft",
      color: "text-secondary",
      count: 0,
    },
    {
      id: "walk",
      title: "Rundgang",
      icon: QUICK_ICONS.walk,
      tile: "bg-primary-faint",
      color: "text-primary",
      count: 0,
    },
    ...(isLead
      ? [
          {
            id: "inspections" as HomeSection,
            title: "Kontrolle",
            icon: QUICK_ICONS.inspections,
            tile: "bg-secondary-soft",
            color: "text-secondary",
            count: 0,
          },
          {
            id: "contracts" as HomeSection,
            title: "Verträge",
            icon: QUICK_ICONS.contracts,
            tile: "bg-primary-faint",
            color: "text-primary",
            count: 0,
          },
          {
            id: "invoices" as HomeSection,
            title: "Rechnungen",
            icon: QUICK_ICONS.invoices,
            tile: "bg-secondary-soft",
            color: "text-secondary",
            count: 0,
          },
        ]
      : []),
  ];

  return (
    <div>
      {/* ── Begrüßung (11.12.2026): Hallo-Figur (Blob, weiß, dezentes
          Winken) direkt bei der Headline; der Satz kommt LIVE aus dem
          Backend (/api/greeting — Probleme/Positives/Tageszeit aus
          echten Daten), der Name bleibt die ruhige zweite Zeile.
          Spacing bewusst ENGER als früher (ruhiger Rhythmus), die
          Laufweite bleibt wie im Rest der App (tracking-tight). ──── */}
      {/* Aufbau (Stefan, 11.12.2026, 16:08 Uhr): Die IRIS steht VOR
          der Begrüßung — erst die Figur, darunter die zwei Zeilen:
          „Guten Tag, <Situations-Satz>" (Komma-Form aus /api/greeting)
          und darunter ruhig der Name. Zeilenhöhe eng. */}
      <div className="flex flex-col items-start">
        <div className="flex w-full items-start justify-between gap-3">
          <span className="animate-hallo shrink-0" aria-hidden>
            <KiFigur
              variante="blau"
              zustand="ruhig"
              spell={greetSpell}
              className="h-11 w-11 drop-shadow-[0_3px_8px_rgba(23,20,16,0.20)]"
            />
          </span>
          {/* Gesprochener Tagesbericht (Feature-Paket 16:30 Uhr):
              sitzt NEBEN der Iris — unter der Begrüßung steht
              weiterhin nichts (Regel 16:38 Uhr). */}
          <DailyReportButton />
        </div>
        <h2 className="mt-2.5 text-[24px] font-bold leading-[1.04] tracking-tight lg:text-[28px]">{greetingText || greeting()}</h2>
        {/* FINAL (Stefan, 16:38 Uhr): Unter der Begrüßung steht NICHTS —
            kein Name, keine Unterzeile. Der Name steht nur im Kopf. */}
      </div>

      {/* ── Teilnehmer-Reihen (11.12.2026): je Projekt die Kreise der
          dort heute arbeitenden Personen (Foto, sonst Initialen),
          dazu die aktiven Connectoren als Kreise. Antipbar → Team-/
          Projekt-Ansicht. Mitarbeiter sehen nur ihr eigenes Projekt
          (Logik serverseitig in /api/projects/today). ─────────────── */}
      {!isLead && teamRows.length > 0 && (
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {teamRows.map((row) => (
            <button
              key={row.key}
              onClick={onGoTeam}
              className="rounded-card bg-white p-4 text-left card-soft transition hover:ring-primary/40"
              aria-label={`Team von ${row.name} ansehen`}
            >
              <span className="flex items-center gap-2.5">
                <SiteCircle site={siteByName(sites, row.name)} name={row.name} size={34} />
                <span className="min-w-0 flex-1 truncate text-[15.5px] font-bold tracking-tight">
                  {row.name}
                </span>
                <SitePin site={siteByName(sites, row.name)} name={row.name} isAdmin={isLead} />
                {row.startTime && <span className="shrink-0 text-[13px] font-semibold tabular-nums text-soft">ab {row.startTime} Uhr</span>}
              </span>
              <span className="mt-2 flex flex-wrap items-center gap-1.5">
                {row.members
                  .filter((m) => m.email.toLowerCase() !== (userEmail || "").toLowerCase())
                  .slice(0, 6)
                  .map((m) => (
                  <span
                    key={m.email}
                    className="flex items-center gap-2 rounded-full bg-white py-1 pl-1 pr-3 card-soft"
                  >
                    <span className="relative shrink-0">
                      <Avatar name={m.name} email={m.email} avatarUrl={m.avatarUrl} size={30} />
                      {m.live && (
                        <span className="absolute -bottom-1 -right-1 scale-[0.62]">
                          <LiveDot />
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 leading-tight">
                      <span className="block max-w-[130px] truncate text-[13.5px] font-bold tracking-tight">
                        {m.name.split(" ")[0]}
                      </span>
                      <span className="block max-w-[150px] truncate text-[12px] font-medium text-soft">
                        {m.live ? `Im Einsatz${m.site ? ` · ${m.site}` : ""}` : m.site || "Heute dabei"}
                      </span>
                    </span>
                  </span>
                  ))}
                {row.members.length > 6 && (
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-fill text-[12px] font-bold text-soft card-soft">
                    +{row.members.length - 6}
                  </span>
                )}
                {row.connectors.map((c) => (
                  <span
                    key={c.id}
                    title={c.label}
                    aria-label={c.label}
                    className="ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white card-soft"
                  >
                    {c.id === "claude" ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src="/connectors/claude-glyph.png" alt="" width={18} height={18} />
                    ) : (
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-soft" aria-hidden>
                        <circle cx="8" cy="15" r="4.5" />
                        <path d="M11.2 11.8 20 3m-3.4 1.6 3 3M14.5 6.5l3 3" />
                      </svg>
                    )}
                  </span>
                ))}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* ── „Los geht's"-Karte (11.12.2026): nur solange das Konto keine
          Firma hat — KEIN Auto-Popup; das Typeform-Sheet öffnet erst
          per Tipp. ─────────────────────────────────────────────────── */}
      {company === null && (
        <section className="mt-6 rounded-card p-5 card-soft">
          <h3 className="text-section font-bold tracking-tight">Los geht&apos;s</h3>
          <div className="mt-4 flex flex-col gap-2">
            <button
              onClick={() => setSetupMode("create")}
              className="w-full rounded-full bg-primary px-5 py-3 text-base font-semibold text-white transition hover:bg-primary/85"
            >
              Firma anlegen
            </button>
            <button
              onClick={() => setSetupMode("join")}
              className="w-full rounded-full bg-white px-5 py-3 text-base font-semibold card-soft transition hover:bg-fill"
            >
              Einladung nutzen
            </button>
          </div>
        </section>
      )}
      <CompanySetupSheet
        open={setupMode !== null}
        mode={setupMode || "create"}
        isLead={isLead}
        onClose={() => setSetupMode(null)}
      />

      {/* ── Hero-Aufgabe (11.12.2026): aktuell/laufend bzw. oberste
          heutige Aufgabe — deutlich größer und weiter oben, damit
          sofort klar ist, was die Aufgabe ist: Objekt + Zeitfenster
          + Kategorie groß lesbar, ruhiger Start-Button mit Schrift
          (keine Play-Blase mehr). ─────────────────────────────────── */}
      {active && (
        <button
          onClick={onGoTimesheet}
          className="person-card mt-6 flex w-full items-center gap-4 rounded-card bg-white p-5 text-left card-soft"
        >
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-[13px] font-semibold tracking-tight text-soft">
              <span className={`h-2.5 w-2.5 rounded-full ${active.status === "paused" ? "bg-pause" : "animate-pulse bg-live"}`} aria-hidden />
              {active.status === "paused" ? "Pause läuft" : "Laufende Schicht"}
            </span>
            <span className="mt-1.5 block text-[26px] font-bold leading-[1.08] tracking-tight">
              {active.label || "Schicht"}
            </span>
            <span className="mt-1.5 block text-[15px] tabular-nums text-soft">
              seit {timeLabel(active.startAt)} Uhr · bisher {formatDuration(netMs(active))}
            </span>
          </span>
          <span className="shrink-0 text-[15px] font-semibold text-primary">Öffnen</span>
        </button>
      )}
      {heroTask &&
        (() => {
          const progress = taskProgress(heroTask);
          const entry = entryFor(heroTask);
          const objectName = heroTask.siteName || heroTask.title;
          const category = heroTask.planId ? "Reinigung · Putzplan" : "Aufgabe";
          const categoryColor = heroTask.planId ? "#7763b4" : taskIconColor(heroTask.areas[0]?.icon || "standard");
          return (
            <article className="person-card mt-6 rounded-card bg-white p-5 card-soft">
              <span className="flex items-center gap-2 text-[13px] font-semibold tracking-tight" style={{ color: categoryColor }}>
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: categoryColor }} aria-hidden />
                {category}
                <span className="font-medium text-faint">· Heute</span>
              </span>
              <h3 className="mt-1.5 text-[26px] font-bold leading-[1.08] tracking-tight">{objectName}</h3>
              <p className="mt-1.5 text-[16px] font-medium tabular-nums text-soft">
                {entry ? windowLabel(entry) : heroTask.dueTime ? `bis ${heroTask.dueTime} Uhr` : "Heute"}
                {heroTask.siteName && heroTask.title !== heroTask.siteName ? ` · ${heroTask.title}` : ""}
              </p>
              {progress.total > 0 && (
                <>
                  <p className="mt-1.5 text-[14px] font-semibold tabular-nums text-soft">
                    {progress.done} von {progress.total}{" "}
                    {progress.total === 1 ? "Bereich" : "Bereichen"} erledigt
                  </p>
                  <span className="mt-2.5 flex flex-wrap gap-1.5">
                    {(heroTask.areas || []).map((a) => (
                      <AreaTag key={a.id} icon={a.icon} label={a.label} done={a.done} size="sm" />
                    ))}
                  </span>
                </>
              )}
              <button
                onClick={() => void startFor(heroTask.siteName || heroTask.title)}
                disabled={busy}
                className="press mt-4 flex h-12 items-center rounded-full bg-primary px-7 text-base font-semibold text-white shadow-pop transition hover:bg-primary/80 disabled:opacity-40"
              >
                Start
              </button>
            </article>
          );
        })()}
      {heroEntry && (
        <article className="person-card mt-6 rounded-card bg-white p-5 card-soft">
          <span className="flex items-center gap-2 text-[13px] font-semibold tracking-tight text-primary">
            <span className="h-2 w-2 rounded-full bg-primary" aria-hidden />
            Einsatz
            <span className="font-medium text-faint">· Heute</span>
          </span>
          <h3 className="mt-1.5 text-[26px] font-bold leading-[1.08] tracking-tight">{heroEntry.label || heroEntry.title}</h3>
          <p className="mt-1.5 text-[16px] font-medium tabular-nums text-soft">
            {windowLabel(heroEntry)}
            {heroEntry.label && heroEntry.title !== heroEntry.label ? ` · ${heroEntry.title}` : ""}
          </p>
          <button
            onClick={() => void startFor(heroEntry.label || heroEntry.title)}
            disabled={busy}
            className="press mt-4 flex h-12 items-center rounded-full bg-primary px-7 text-base font-semibold text-white shadow-pop transition hover:bg-primary/80 disabled:opacity-40"
          >
            Start
          </button>
        </article>
      )}

      {/* ── Bento-Grid (Desktop): die Container darunter in einem
          ruhigen Raster statt gleichförmigem Stapel — Inhalte
          bestimmen die Kachelgrößen (globals.css .bento). ─────────── */}
      <div className="bento">
      {/* ── Admin: Betriebs-Übersicht (11.12.2026) ───────────────────── */}
      {isLead && (
        <div className="bento-full">
          <EmployerToday onGoTeam={onGoTeam} />
        </div>
      )}

      {/* ── Stundenzettel-Karte (getönt, Ring in Primär) — beim Admin nur,
          wenn er selbst im Einsatz ist oder heute eine eigene
          Schicht hat; als Bereich bleibt der Stundenzettel bestehen. ── */}
      {(!isLead || active || hasOwnShiftToday) && (
      <button
        onClick={onGoTimesheet}
        className="bento-half mt-6 flex w-full items-center gap-3.5 rounded-card bg-primary-soft px-4 py-3.5 text-left shadow-chip transition hover:brightness-[0.99]"
        aria-label="Zum Stundenzettel"
      >
        <span className="flex shrink-0 flex-col items-center gap-1">
          <BigRing frac={monthSollMs > 0 ? monthIstMs / monthSollMs : 0} pct={ringPct} small />
          <span className="text-[10.5px] font-bold tracking-tight text-primary">IST / SOLL</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15.5px] font-bold tabular-nums tracking-tight">
            {fmtHM(monthIstMs)} <span className="text-[13.5px] font-semibold text-soft">gearbeitet · {monthName}</span>
          </span>
          <span className="mt-0.5 block truncate text-[13.5px] font-medium tabular-nums text-soft">
            {monthSollMs > 0
              ? `Soll ${fmtHM(monthSollMs)} · noch ${fmtHM(Math.max(0, monthSollMs - monthIstMs))} offen${monthBreakMs > 0 ? ` · Pausen ${fmtHM(monthBreakMs)}` : ""}`
              : "Noch kein Soll geplant — Einsätze erscheinen hier automatisch."}
          </span>
        </span>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-primary shadow-chip">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>
        </span>
      </button>
      )}

      {/* ── Heutige Aufgaben (Rest — die oberste steht als Hero oben) ── */}
      {tasksTotal > 0 && (
      <div className="bento-full bento-tasks">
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
        {listTasks.map((t) => {
          const progress = taskProgress(t);
          const entry = entryFor(t);
          const objectName = t.siteName || t.title;
          const category = t.planId ? "Reinigung · Putzplan" : "Aufgabe";
          const categoryColor = t.planId ? "#7763b4" : taskIconColor(t.areas[0]?.icon || "standard");
          const isRunningHere = Boolean(active && active.label && (active.label === objectName || active.label === t.title));
          return (
            <article key={t.id} className="flex items-center gap-4 rounded-card bg-white px-5 py-4 card-soft">
              <button onClick={() => onNavigate("tasks")} className="min-w-0 flex-1 text-left" aria-label={`Aufgabe ${objectName} öffnen`}>
                <span className="flex items-center gap-2 text-[13px] font-semibold" style={{ color: categoryColor }}>
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: categoryColor }} aria-hidden />
                  {category}
                  {progress.total > 0 && (
                    <span className="font-semibold text-soft">
                      · {progress.done} von {progress.total} {progress.total === 1 ? "Bereich" : "Bereichen"}
                    </span>
                  )}
                </span>
                <span className="mt-1 block truncate text-[19px] font-bold leading-[1.2] tracking-tight">{objectName}</span>
                <span className="mt-0.5 block text-[13px] font-medium tabular-nums text-soft">
                  {entry ? windowLabel(entry) : t.dueTime ? `bis ${t.dueTime} Uhr` : "Heute"}
                  {t.siteName && t.title !== t.siteName ? ` · ${t.title}` : ""}
                </span>
              </button>
              {progress.complete ? (
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-live/15 text-live" aria-label="Erledigt">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M4 12.5l5 5L20 6.5" />
                  </svg>
                </span>
              ) : isRunningHere ? (
                <button
                  onClick={onGoTimesheet}
                  aria-label="Zur laufenden Session"
                  className="press flex h-11 shrink-0 items-center gap-2 rounded-full bg-live px-4 text-[14px] font-semibold text-white transition hover:bg-live/80"
                >
                  <span className="h-2 w-2 animate-pulse rounded-full bg-white" aria-hidden />
                  Läuft
                </button>
              ) : (
                <button
                  onClick={() => void startFor(t.siteName || t.title)}
                  disabled={busy || Boolean(active)}
                  aria-label={`Schicht für ${objectName} starten`}
                  className="press flex h-11 shrink-0 items-center rounded-full bg-primary px-5 text-[15px] font-semibold text-white shadow-pop transition hover:bg-primary/80 disabled:opacity-40"
                >
                  Start
                </button>
              )}
            </article>
          );
        })}

        {listEntries.map((e) => (
          <article key={e.id} className="flex items-center gap-4 rounded-card bg-white px-5 py-4 card-soft">
            <div className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-[13px] font-semibold text-primary">
                <span className="h-2 w-2 rounded-full bg-primary" aria-hidden />
                Einsatz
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
              className="press flex h-11 shrink-0 items-center rounded-full bg-primary px-5 text-[15px] font-semibold text-white shadow-pop transition hover:bg-primary/80 disabled:opacity-40"
            >
              Start
            </button>
          </article>
        ))}

        {tasksTotal === 0 && <EmptyState title="Heute nichts geplant." />}
      </div>
      </div>
      )}

      {/* ── Spiel-Karte (Gamification): Level + Coins, ein Tipp zum Fortschritt ── */}
      {gameInfo && (
        <button
          type="button"
          onClick={() => onNavigate("fortschritt")}
          className="bento-half press mt-10 flex w-full items-center gap-4 rounded-card bg-secondary-soft px-5 py-4 text-left card-soft transition hover:ring-secondary/40"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold text-secondary">
              Level {gameInfo.level} · {gameInfo.levelName}
            </span>
            <span className="mt-1 block truncate text-[17px] font-bold leading-[1.15] tracking-tight">
              {gameInfo.balance} Coins gesammelt
            </span>
            <span className="mt-2 block h-2 overflow-hidden rounded-full bg-white">
              <span
                className="block h-full rounded-full bg-secondary transition-all duration-700"
                style={{ width: `${Math.round(gameInfo.progress * 100)}%` }}
              />
            </span>
            <span className="mt-1.5 block text-[12.5px] text-soft">
              {gameInfo.nextName
                ? `Noch ${gameInfo.toGo} Coins bis ${gameInfo.nextName} — du schaffst das!`
                : "Höchstes Level — Legenden-Status!"}
            </span>
          </span>
          <span aria-hidden className="shrink-0 text-[20px] text-secondary">›</span>
        </button>
      )}

      {/* ── Schnellzugriffe ──────────────────────────────────────────── */}
      <div className="bento-half">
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

      </div>
      </div>

      {/* ── Festag-Entscheidungen ────────────────────────────────────── */}
      {festag && festag.decisions.length > 0 && (
        <section className="mt-10">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-section font-bold tracking-tight">Offene Entscheidungen</h3>
            {festag.mode === "demo" && (
              <span className="shrink-0 rounded-full bg-fill px-2.5 py-1 text-[11px] font-semibold text-soft">
                Demo
              </span>
            )}
          </div>
          <div className="mt-3 flex flex-col gap-3">
            {festag.decisions.map((d) => (
              <article key={d.id} className="rounded-card px-5 py-4 card-soft">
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
                  Entscheiden
                </a>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
