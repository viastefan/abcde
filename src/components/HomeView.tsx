"use client";

import EarningsCard from "./EarningsCard";
import SiteBriefing from "./SiteBriefing";
import { KeyIcon, KEYS_EVENT } from "./KeysPanel";
import { rangeTimes as rangeTimes, formatDuration as formatDuration } from "@/lib/types";
import { InviteCard } from "./InviteSheet";
import PlanWithAi from "./PlanWithAi";
import KiFeed from "./KiFeed";
import PlanReleaseCard from "./PlanRelease";
import { HandoverNotes } from "./Notes";
import { cloneElement, isValidElement, useCallback, useEffect, useMemo, useRef, useState, type ReactElement, type ReactNode } from "react";
import {
  breakMsTotal,
  netMs,
  taskProgress,
  type FestagDecision,
  type JobSite,
  type ScheduleEntry,
  type Shift,
  type Task,
  type UserRole,
} from "@/lib/types";
import { captureSource } from "@/lib/source";
import AreaTag from "./AreaTag";
import Avatar from "./Avatar";
import LiveDot from "./LiveDot";
import LiveShiftTimer from "./LiveShiftTimer";
import EmployerToday from "./EmployerToday";
import CompanySetupSheet from "./CompanySetupSheet";
import FirstSetup from "./FirstSetup";
import FirstSteps from "./FirstSteps";
import { ImportWizardHost } from "./ImportWizard";
import GoogleMap from "./GoogleMap";
import TaskDetail from "./TaskDetail";
import ObjectBoard from "./ObjectBoard";
import TasksBoard from "./TasksBoard";
import HomeObjects from "./HomeObjects";
import { getActiveSite, setActiveSite, SITE_EVENT } from "@/lib/site-context";
import Sheet from "./Sheet";
import NativeConfirm from "./NativeConfirm";
import TwoLineHeading from "./TwoLineHeading";
import TeamLive, { type TeamPerson } from "./TeamLive";
import InfoChip, { ChipIcon } from "./InfoChip";
import ObjectIcon from "./ObjectIcon";
import ObjectHead from "./ObjectHead";
import { myObjects, nextLabel, hm } from "./MyObjects";
import { runShiftAction, type ShiftActionKind } from "@/lib/shiftaction";
import { loadQueue, OFFLINE_QUEUE_EVENT } from "@/lib/offlinequeue";
import { matchSite, osmPointUrl } from "@/lib/geo";
import { EmptyState } from "./UiStates";
import { useT } from "@/lib/i18n/client";

type TFn = (key: string, vars?: Record<string, string | number>) => string;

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

/** Person aus /api/projects/today (Team-Feld) — für die Crew-Reihe. */
type ShiftCrewPerson = {
  name: string;
  email: string;
  avatarUrl?: string;
  memberRole?: string;
  isOwner: boolean;
  /** Läuft gerade eine Schicht (laufend oder pausiert)? */
  live?: boolean;
  /** Objekt der laufenden Schicht. */
  site?: string;
  /** Beginn der laufenden Schicht (ISO). */
  since?: string;
  paused?: boolean;
  /** Arbeitsort — nur soweit die Sichtbarkeits-Regel es erlaubt. */
  geo?: { lat: number; lng: number; kind: "live" | "start" | "site"; at?: string };
  nextStart?: string;
  plannedToday?: boolean;
};

function todayStr(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}
function greeting(tr: TFn): string {
  const h = new Date().getHours();
  if (h < 11) return tr("home.goodMorning");
  if (h < 18) return tr("home.goodDay");
  return tr("home.goodEvening");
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
function windowLabel(e: ScheduleEntry, tr: TFn): string {
  const mins = plannedMinutes(e);
  const dur = mins ? ` · ${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, "0")} h` : "";
  return `${tr("home.timeRange", { range: `${e.startTime} → ${e.endTime || "…"}` })}${dur}`;
}
/** „Heute" / „Morgen" / „Mo., 15. Dez." für einen Plan-Eintrag. */
function dayLabelFor(date: string, tr: TFn, locale: string): string {
  if (date === todayStr()) return tr("common.today");
  if (date === todayStr(new Date(Date.now() + 24 * 3600 * 1000))) return tr("common.tomorrow");
  return new Date(`${date}T12:00:00`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
}
/** Google-Maps-Navigation zum Objekt (Stefan, 12.12.2026, 14:15 Uhr):
    Deep-Link mit den exakten Koordinaten — ein Tipp und die Route steht. */
function mapsRouteUrl(site: JobSite): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${site.lat},${site.lng}`;
}

/** Großer Fortschritts-Ring der Stundenzettel-Karte (Primärfarbe). */
/** „2 Std. 14 Min." / „35 Min." seit einem Zeitpunkt. */
function sinceLabel(iso: string): string {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (min < 60) return `${min} Min.`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} Std. ${m} Min.` : `${h} Std.`;
}
function clockLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
}

/** Kleiner ruhiger Fortschrittsring (grau, Füllung in Tinte) für die Zeitkarte. */
function CalmRing({ frac, pct }: { frac: number; pct: number | null }) {
  const size = 46;
  const r = (size - 7) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center text-ink" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="5" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.75"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, Math.max(0, frac)))}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="absolute text-[14px] font-bold tabular-nums">{pct !== null ? `${pct}%` : ""}</span>
    </span>
  );
}

/** Schnellzugriffe tragen dieselben 3D-Icons wie die Seitenleiste
 *  (Stefan, 13.12.2026). Abschnitte ohne eigenes Seitenleisten-Icon
 *  bekommen das nächstpassende aus derselben Familie. */
const QUICK_SHORT: Record<string, string> = { nachtrag: "Nachtragen", materials: "Material", inspections: "Kontrolle" };
const QUICK_3D: Record<string, string> = {
  nachtrag: "/icons3d/sanduhr.png",
  absences: "/icons3d/kalender.png",
  materials: "/icons3d/preise.png",
  tasks: "/icons3d/aufgaben.png",
  forms: "/icons3d/vertrag.png",
  documents: "/icons3d/dokumente.png",
  devices: "/icons3d/geraet.png",
  walk: "/icons3d/rundgang.png",
  inspections: "/icons3d/kontrolle.png",
  contracts: "/icons3d/vertrag.png",
  invoices: "/icons3d/rechnung.png",
};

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
/** Dashboard ohne unnötige Container (Stefan, 14.12.2026): Starter-Karte aus, Demo-Entscheidungen aus. */
const SHOW_STARTER = false as boolean;
const SHOW_DEMO_DECISIONS_OR_LIVE = (mode: string) => mode !== "demo";

export default function HomeView({
  userName,
  userEmail,
  userAvatarUrl,
  userRole,
  shifts,
  onGoTimesheet,
  startSlot,
  onGoTeam,
  onNavigate,
}: {
  userName: string;
  userEmail?: string;
  userAvatarUrl?: string;
  userRole: UserRole;
  shifts: Shift[];
  onGoTimesheet: () => void;
  /** Zusammenlegung „Neu starten" + Startseite (Stefan, 13.12.2026):
   *  der große Schicht-Container steht hier anstelle der kleinen
   *  Schicht-Karte und der „Nächste Schicht"-Karte. */
  startSlot?: ReactNode;
  onGoTeam?: () => void;
  onNavigate: (section: HomeSection) => void;
}) {
  const { t: tr, lang, locale } = useT();
  const [plan, setPlan] = useState<ScheduleEntry[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  // Team-Stand von heute (/api/projects/today): Wer ist gerade live
  // in einer Schicht — für die Crew-Reihe in der Schicht-Karte
  // (Stefan, 12.12.2026, 11:08 Uhr).
  const [teamToday, setTeamToday] = useState<ShiftCrewPerson[]>([]);
  const [teamIndustry, setTeamIndustry] = useState<string | undefined>(undefined);
  // Team-Stand ruhig nachladen (Live-Tafel + Live-Markierung an den
  // Objekten): einmal beim Start, dann jede Minute — kein Flackern.
  const loadTeamToday = useCallback(async () => {
    const res = await fetch("/api/projects/today", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = await res.json().catch(() => null);
    if (d && Array.isArray(d.team)) setTeamToday(d.team as ShiftCrewPerson[]);
    if (d?.company?.industry) setTeamIndustry(String(d.company.industry));
  }, []);
  useEffect(() => {
    const t = setInterval(() => void loadTeamToday(), 60_000);
    return () => clearInterval(t);
  }, [loadTeamToday]);
  const [festag, setFestag] = useState<{ mode: "demo" | "live"; decisions: FestagDecision[] } | null>(null);
  const [company, setCompany] = useState<{ name: string } | null | undefined>(undefined);
  const [counts, setCounts] = useState({ absences: 0, materials: 0, forms: 0 });
  // Offene Einladungen an dieses Konto (nur solange es keine Firma hat).
  const [pendingInvites, setPendingInvites] = useState<{ token: string; companyName: string; inviterName: string; role: string }[]>([]);
  const [inviteBusy, setInviteBusy] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joinState, setJoinState] = useState<"idle" | "busy" | "error">("idle");
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);
  // Dynamische Begrüßung aus dem Backend (echte Daten, /api/greeting)
  // und die Teilnehmer-Reihen (Projekte von heute, /api/projects/today).
  const [greetingText, setGreetingText] = useState<string | null>(null);
  // Begrüßung IMMER frisch (Bug-Fix, Stefan, 12.12.2026, 11:17 Uhr):
  // Früher wurde der Satz EINMAL beim Mount geladen und blieb stehen —
  // nach dem Schichtende sagte die Überschrift weiter „Schicht läuft".
  // Jetzt eigener Loader: neu berechnet bei JEDEM Wechsel des
  // Schicht-Zustands (Start/Pause/Stopp) und bei Rückkehr in die App
  // (Focus/Sichtbarkeit) — die Begrüßung zeigt den echten Stand.
  // Ruhige Begrüßung (Stefan, 13.12.2026): NICHT bei jedem Öffnen ein
  // neuer Satz. Der Satz passt zur Tageszeit bzw. Lage und bleibt
  // stehen; erst beim 3. Öffnen in derselben Lage kommt ein neuer.
  // Wechselt die Lage (Morgen → Tag, Schicht startet), sofort neu.
  const greetOpenAt = useRef(0);
  const loadGreeting = useCallback(async (force = false) => {
    const KEY = "schifta:greeting:v2";
    let stored: { text: string; group: string; n: number } | null = null;
    try {
      stored = JSON.parse(window.localStorage.getItem(KEY) || "null");
    } catch { /* ignore */ }
    if (stored?.text) setGreetingText(stored.text);
    const qs = stored?.text ? `?last=${encodeURIComponent(stored.text)}` : "";
    const res = await fetch(`/api/greeting${qs}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const d = await res.json().catch(() => null);
    if (!d?.text) return;
    const group = String(d.group || "");
    const n = (stored?.n ?? 0) + 1;
    const keep = !force && stored?.text && stored.group === group && n < 3;
    const next = keep ? { ...stored!, n } : { text: d.text as string, group, n: 0 };
    setGreetingText(next.text);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch { /* ignore */ }
  }, []);
  /** Ein „Öffnen" zählt nur, wenn die App vorher mind. 30 s weg war. */
  const openGreeting = useCallback(() => {
    const now = Date.now();
    if (now - greetOpenAt.current < 30_000) return;
    greetOpenAt.current = now;
    void loadGreeting();
  }, [loadGreeting]);
  const activeShiftKey = (() => {
    const a = shifts.find((s) => s.status === "running" || s.status === "paused");
    return a ? `${a.id}:${a.status}` : "none";
  })();
  const prevShiftKey = useRef<string | null>(null);
  useEffect(() => {
    if (prevShiftKey.current !== null && prevShiftKey.current !== activeShiftKey) {
      void loadGreeting(true);
    }
    prevShiftKey.current = activeShiftKey;
  }, [activeShiftKey, loadGreeting]);
  useEffect(() => {
    const onFocus = () => openGreeting();
    const onVis = () => {
      if (document.visibilityState === "visible") openGreeting();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [openGreeting]);
  // Spiel-Karte (Gamification): Level + Coins kompakt auf der Home.
  const [gameInfo, setGameInfo] = useState<{
    balance: number;
    level: number;
    levelName: string;
    progress: number;
    toGo: number;
    nextName: string | null;
  } | null>(null);
  // Projekt-Filter der Kopfzeile (Stefan, 22:58 Uhr): Die Home folgt
  // dem gewählten Projekt — Sommer-Inhalte erscheinen NUR bei Sommer
  // oder „Alle Projekte", nicht in der Stadtpark-Ansicht.
  const [siteFilter, setSiteFilter] = useState("");
  // Firmen-Objekte (mit Koordinaten/Adresse) für Standort-Banner +
  // Aufgaben-Detailseite.
  const [companySites, setCompanySites] = useState<JobSite[]>([]);
  // Firmen-Mitglieder (für den Auftraggeber-Namen im Projekt-Grid)
  // und das geöffnete Projekt-Detail (Stefan, 12.12.2026, 11:42 Uhr).
  const [companyMembers, setCompanyMembers] = useState<{ name: string; email: string; memberRole?: string; avatarUrl?: string }[]>([]);
  const [detailProject, setDetailProject] = useState<JobSite | null>(null);
  // Nach dem Schichtstart direkt zur Seite des Objekts (12:20 Uhr):
  // Leitung → Objekt-Akte, Team → Projekt-Details mit Team und Aufgaben.
  const sitesRef = useRef<JobSite[]>([]);
  const isLeadRef = useRef(false);
  useEffect(() => {
    const on = (e: Event) => {
      const label = (e as CustomEvent<{ label?: string }>).detail?.label;
      if (!label) return;
      const site = matchSite(sitesRef.current, label);
      if (!site) return;
      window.setTimeout(() => {
        if (isLeadRef.current) window.dispatchEvent(new CustomEvent("schifta:object-select", { detail: site.id }));
        else setDetailProject(site);
      }, 1400);
    };
    window.addEventListener("schifta:shift-started", on);
    return () => window.removeEventListener("schifta:shift-started", on);
  }, []);
  // Aufgaben-Detailseite (Stefan, 22:59 Uhr): geöffnete Aufgabe —
  // ersetzt die Dashboard-Ansicht, Zurück über die Kopfzeile.
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  // Standort-Banner weggeklickt? (je Projekt gemerkt)
  const [bannerHidden, setBannerHidden] = useState(false);

  // PERFORMANCE (Stefan, 23:04 Uhr): Der Tick lief jede SEKUNDE und
  // rendete die komplette Home neu — jetzt alle 30 s (die angezeigten
  // Dauern haben Minuten-Genauigkeit, mehr braucht es nicht).
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  // Projekt-Filter aus der Kopfzeile live mitnehmen.
  useEffect(() => {
    const apply = (name: string) => {
      setSiteFilter(name);
      try {
        setBannerHidden(name ? window.localStorage.getItem(`schifta:site-banner:${name}`) === "hide" : false);
      } catch {
        setBannerHidden(false);
      }
    };
    apply(getActiveSite());
    const onChange = (e: Event) => apply((e as CustomEvent<string>).detail || "");
    window.addEventListener(SITE_EVENT, onChange);
    return () => window.removeEventListener(SITE_EVENT, onChange);
  }, []);

  // Detailseite (Stefan, 13.12.2026): kein Zurück-Knopf — die
  // Seitenleiste führt zurück („Home" schließt das Detail). Das KI-Feld
  // erfährt per Ereignis, dass ein Detail offen ist.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("schifta:detail-open", { detail: Boolean(detailTask) }));
    return () => {
      window.dispatchEvent(new CustomEvent("schifta:detail-open", { detail: false }));
    };
  }, [detailTask]);
  useEffect(() => {
    const reset = () => {
      setDetailTask(null);
      setDetailProject(null);
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("schifta:nav-reset", reset);
    return () => window.removeEventListener("schifta:nav-reset", reset);
  }, []);
  // Suche → Aufgabe öffnen (Stefan, 13.12.2026): Die Suche legt die
  // gesuchte Aufgaben-ID ab und feuert „schifta:open-task"; sobald die
  // Aufgabe geladen ist, öffnet sich ihre Detailseite.
  const [openReq, setOpenReq] = useState(0);
  useEffect(() => {
    const on = () => setOpenReq((n) => n + 1);
    window.addEventListener("schifta:open-task", on);
    return () => window.removeEventListener("schifta:open-task", on);
  }, []);
  useEffect(() => {
    let want: string | null = null;
    try {
      want = sessionStorage.getItem("schifta:open-task");
    } catch {
      want = null;
    }
    if (!want) return;
    const hit = tasks.find((t) => t.id === want);
    if (!hit) return;
    try {
      sessionStorage.removeItem("schifta:open-task");
    } catch {
      /* egal */
    }
    setDetailProject(null);
    setDetailTask(hit);
    window.scrollTo({ top: 0 });
  }, [tasks, openReq]);

  // App-Verlauf (Desktop-Zurück in der Seitenleiste): jedes geöffnete
  // Detail meldet einen Schritt an; „schifta:nav-back" schließt das
  // innerste offene Detail.
  const detailRef = useRef<{ task: boolean; project: boolean }>({ task: false, project: false });
  useEffect(() => {
    if (detailTask && !detailRef.current.task) window.dispatchEvent(new Event("schifta:nav-detail"));
    detailRef.current.task = Boolean(detailTask);
  }, [detailTask]);
  useEffect(() => {
    if (detailProject && !detailRef.current.project) window.dispatchEvent(new Event("schifta:nav-detail"));
    detailRef.current.project = Boolean(detailProject);
  }, [detailProject]);
  useEffect(() => {
    const back = (e: Event) => {
      const d = (e as CustomEvent<{ handled: boolean }>).detail;
      if (!d || d.handled) return;
      if (detailRef.current.task) {
        d.handled = true;
        setDetailTask(null);
      } else if (detailRef.current.project) {
        d.handled = true;
        setDetailProject(null);
      }
      if (d.handled) window.scrollTo({ top: 0 });
    };
    window.addEventListener("schifta:nav-back", back);
    return () => window.removeEventListener("schifta:nav-back", back);
  }, []);

  useEffect(() => {
    // PERFORMANCE (Stefan, 23:04 Uhr): Zwei Stufen. SOFORT nur das,
    // was die sichtbare Home trägt (Plan, Aufgaben, Firma). Alles
    // andere (Begrüßungs-Satz, Spielstand, Festag, Zähler) kommt
    // 450 ms später — es konkurriert nicht mehr mit dem ersten
    // Bild und die Home steht spürbar früher.
    // Kern-Daten der Home (Plan, Aufgaben, Firma + Team) als EINE
    // wiederholbare Funktion: läuft beim Start und danach im Live-Takt
    // der Shell (schifta:live-tick, alle 20 s solange die App sichtbar
    // ist) — vorher lud die Home genau einmal, neue Mitglieder,
    // Aufgaben und Pläne erschienen erst nach einem Neuladen.
    const loadCore = () => {
      void (async () => {
        const res = await fetch("/api/schedule", { cache: "no-store" }).catch(() => null);
        if (res?.ok) setPlan((await res.json()).entries || []);
      })();
      void (async () => {
        const res = await fetch("/api/tasks", { cache: "no-store" }).catch(() => null);
        if (res?.ok) setTasks((await res.json()).tasks || []);
      })();
      void (async () => {
        const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
        if (res?.ok) {
          const d = await res.json();
          setCompany(d.company || null);
          setCompanySites((d.company?.sites || []) as JobSite[]);
          setCompanyMembers((d.members || []) as { name: string; email: string; memberRole?: string; avatarUrl?: string }[]);
          setPendingInvites(Array.isArray(d.pendingInvites) ? d.pendingInvites : []);
        }
      })();
    };
    loadCore();
    window.addEventListener("schifta:live-tick", loadCore);
    window.addEventListener("schifta:tasks-changed", loadCore);
    window.addEventListener("schifta:company-changed", loadCore);
    const deferred = window.setTimeout(() => {
      void (async () => {
        const res = await fetch("/api/festag/decisions", { cache: "no-store" }).catch(() => null);
        if (res?.ok) setFestag(await res.json());
      })();
      void (async () => {
        const res = await fetch("/api/game/me", { cache: "no-store" }).catch(() => null);
        if (res?.ok) {
          const d = await res.json();
          if (d.enabled === false) return;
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
      openGreeting();
      // Crew der laufenden Schicht (Live-Stand je Person + Objekt
      // ihrer Schicht) — speist die Profilbild-Reihe in der Karte.
      void loadTeamToday();
      // Offene Zähler für die Schnellzugriffe (je Rolle die passende
      // Sicht: die APIs liefern Admins alles, Mitgliedern nur ihre
      // eigenen).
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
    }, 450);
    return () => {
      window.clearTimeout(deferred);
      window.removeEventListener("schifta:live-tick", loadCore);
      window.removeEventListener("schifta:tasks-changed", loadCore);
      window.removeEventListener("schifta:company-changed", loadCore);
    };
  }, []);

  /** Offene Einladung mit einem Tipp annehmen (gleicher Weg wie der
   *  Einladungs-Link: POST /api/invite/<token>). */
  async function acceptPendingInvite(token: string) {
    if (inviteBusy) return;
    setInviteBusy(token);
    setInviteError("");
    const res = await fetch(`/api/invite/${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: captureSource() }),
    }).catch(() => null);
    if (res?.ok) {
      // Rolle/Firma haben sich geändert — sauber neu laden.
      window.location.reload();
      return;
    }
    const d = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
    setInviteBusy("");
    setInviteError(d?.error ? `${d.error} ${tr("home.askNewInvite")}` : tr("common.tryAgain"));
  }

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
  isLeadRef.current = isLead;
  sitesRef.current = companySites;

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
  const monthName = new Date().toLocaleDateString(locale, { month: "long" });

  const active = shifts.find((s) => s.status === "running" || s.status === "paused");
  const [setupMode, setSetupMode] = useState<"create" | "join" | null>(null);
  // Einstieg nach dem Login (Unternehmen oder Mitarbeiter): nur ohne Firma
  // und ohne offene Einladung; „Später" gilt für diese Sitzung.
  const [onboardingLater, setOnboardingLater] = useState(true);
  // Einmal gestartet, bleibt der Einstieg offen, bis er selbst fertig ist
  // (das Anlegen der Firma setzt `company` und würde ihn sonst vorzeitig
  // schließen, bevor der Erfolgsmoment erscheint).
  const [setupStarted, setSetupStarted] = useState(false);
  useEffect(() => {
    if (company === null && pendingInvites.length === 0 && !onboardingLater) setSetupStarted(true);
  }, [company, pendingInvites.length, onboardingLater]);
  useEffect(() => {
    try {
      setOnboardingLater(sessionStorage.getItem("schifta:onboarding-later") === "1");
    } catch {
      setOnboardingLater(false);
    }
  }, []);
  // Kein Dashboard-Aufblitzen vor der Einrichtung (Stefan, 14.12.2026): solange
  // unbekannt ist, ob es schon eine Firma gibt, deckt ein leerer Grund die Seite
  // ab — aber nur, wenn dieses Gerät noch nie eine Firma gesehen hat.
  const [knownCompany, setKnownCompany] = useState(true);
  useEffect(() => {
    let t = 0;
    try {
      const known = localStorage.getItem("schifta:has-company") === "1";
      setKnownCompany(known);
      // Sicherung: nie länger als 5 s leer, auch wenn das Laden hängt.
      if (!known) t = window.setTimeout(() => setKnownCompany(true), 5000);
    } catch {
      setKnownCompany(true);
    }
    return () => window.clearTimeout(t);
  }, []);
  useEffect(() => {
    if (company === undefined) return;
    try {
      if (company) localStorage.setItem("schifta:has-company", "1");
      else localStorage.removeItem("schifta:has-company");
    } catch {
      /* ignorieren */
    }
  }, [company]);

  /* ── Direkte Aktionen in der Schicht-Karte (Stefan, 12.12.2026,
     19:46 Uhr): Pause/Fortsetzen + Schicht beenden sitzen oben rechts
     IN der Karte — kein Öffnen der Uhr-Ansicht mehr nötig. Beenden
     fragt vorher im nativen Plattform-Dialog nach (NativeConfirm).
     Der Ablauf selbst ist exakt der der Uhr-Ansicht (lib/shiftaction:
     Server-Zeit, Offline-Warteschlange, Feierabend-Overlay). ─────── */
  const [cardBusy, setCardBusy] = useState<ShiftActionKind | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [cardHint, setCardHint] = useState("");
  const [queueTick, setQueueTick] = useState(0);
  useEffect(() => {
    const onQueue = () => setQueueTick((n) => n + 1);
    window.addEventListener(OFFLINE_QUEUE_EVENT, onQueue);
    return () => window.removeEventListener(OFFLINE_QUEUE_EVENT, onQueue);
  }, []);
  // Anzeige-Stand der Karte: Server-Schicht + offline erfasste
  // Stempel dieser Schicht verschmolzen (wie die Uhr-Ansicht in
  // Clock.tsx) — eine offline gelegte Pause/Stopp zeigt die Karte
  // sofort richtig, bis der Sync den Server-Stand angleicht.
  const displayActive = useMemo<Shift | null>(() => {
    if (!active) return null;
    const s: Shift = { ...active, breaks: (active.breaks || []).map((b) => ({ ...b })) };
    for (const q of loadQueue()) {
      if (q.shiftId !== s.id) continue;
      if (q.kind === "pause" && s.status === "running") {
        s.status = "paused";
        s.breaks = [...s.breaks, { id: `q-${q.qid}`, startAt: q.at }];
      } else if (q.kind === "resume" && s.status === "paused") {
        s.status = "running";
        const open = s.breaks.find((b) => !b.endAt);
        if (open) open.endAt = q.at;
      } else if (q.kind === "stop" && s.status !== "done") {
        s.status = "done";
        s.endAt = q.at;
        const open = s.breaks.find((b) => !b.endAt);
        if (open) open.endAt = q.at;
      }
    }
    return s.status === "done" ? null : s;
  }, [active, queueTick]);

  async function cardAct(kind: ShiftActionKind) {
    if (!displayActive || cardBusy) return;
    setCardBusy(kind);
    setCardHint("");
    const result = await runShiftAction(displayActive, kind);
    setCardBusy(null);
    if (!result.ok) setCardHint(result.error);
  }
  // Eigene Schicht heute (für die Admin-Startseiten-Regel 11.12.2026).
  const todayLocal = new Date().toDateString();
  const hasOwnShiftToday = shifts.some((s) => new Date(s.startAt).toDateString() === todayLocal);
  const myObjectList = useMemo(
    () =>
      myObjects({
        sites: companySites,
        plan,
        shifts,
        taskSites: tasks.map((t) => t.siteName || "").filter(Boolean),
        userEmail,
        crewSites: teamToday.map((p) => p.site || "").filter(Boolean),
      }),
    [companySites, plan, shifts, tasks, userEmail, teamToday],
  );
  // Projekt-Filter (Stefan, 22:58 Uhr): Ist ein Projekt gewählt,
  // zählen NUR dessen Aufgaben/Einsätze — Inhalte anderer Projekte
  // (z. B. Praxis Dr. Sommer) erscheinen in der Stadtpark-Ansicht
  // NICHT mehr. „Alle Projekte" (leer) zeigt alles.
  const atSite = (siteName?: string, title?: string) =>
    !siteFilter || siteName === siteFilter || title === siteFilter;
  const todaysTasks = useMemo(
    () =>
      tasks
        .filter((t) => t.date === today && atSite(t.siteName, t.title))
        .sort((a, b) => Number(taskProgress(a).complete) - Number(taskProgress(b).complete)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tasks, today, siteFilter],
  );
  const todaysEntries = useMemo(
    () => plan.filter((e) => e.date === today).sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [plan, today],
  );
  // Einsätze ohne Aufgabe (und keine Plan-Einsätze — die haben ihre Aufgabe).
  const bareEntries = todaysEntries.filter(
    (e) => !e.planId && !todaysTasks.some((t) => t.title === e.title) && atSite(e.label, e.title),
  );

  function entryFor(task: Task): ScheduleEntry | undefined {
    return todaysEntries.find(
      (e) => (task.planId && e.planId === task.planId) || e.title === task.title,
    );
  }

  // NÄCHSTE ANSTEHENDE SCHICHT (Stefan, 12.12.2026, 14:14 Uhr):
  // Der Mitarbeiter sieht im Dashboard seine nächste geplante
  // Schicht, BEVOR sie läuft — respektiert den Projekt-Filter
  // (bei „Alle Projekte" die nächste über alle Projekte, bei einem
  // gewählten Projekt die nächste dort). Dazu der genaue Standort
  // des Objekts (14:15 Uhr): Adresse + Karte, antippbar → Route.
  const nextEntry = useMemo(() => {
    const now = new Date();
    const t = todayStr(now);
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    return plan
      .filter((e) => atSite(e.label, e.title))
      .filter((e) => e.date > t || (e.date === t && e.startTime > hhmm))
      .sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`))[0];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, siteFilter]);
  const nextSite = nextEntry ? matchSite(companySites, nextEntry.label || nextEntry.title) : null;

  // Aufgaben-Start startet KEINE Zeit (Stefan, 22:13 Uhr): „Öffnen"
  // führt auf die eigene grosse Aufgaben-Seite (Stefan, 22:59 Uhr)
  // — die Zeiterfassung startet einzig bewusst in der Uhr-Ansicht.
  // ── Slide-Container (Stefan, 22:58 Uhr): Mehrere Aufgaben oben
  // stehen in einem HORIZONTALEN Slide-Container (Repeater) — die
  // Karten lassen sich seitlich sliden, je gewähltem Projekt. ──────
  // Live-Besetzung je Objekt (Team-Paket, 13.12.2026): wer GERADE an
  // diesem Objekt im Einsatz ist — nur Personen, deren Objekt der Server
  // diesem Betrachter zeigt (Sichtbarkeits-Regel serverseitig).
  const liveAt = (objectName: string): ShiftCrewPerson[] => {
    const key = objectName.trim().toLowerCase();
    if (!key) return [];
    return teamToday.filter((p) => p.live && (p.site || "").trim().toLowerCase() === key);
  };
  const liveLine = (people: ShiftCrewPerson[]): string => {
    const me = (userEmail || "").toLowerCase();
    const isMe = (p: ShiftCrewPerson) => p.email.toLowerCase() === me;
    const names = people.map((p) => (isMe(p) ? tr("home.you") : p.name.split(" ")[0] || p.name));
    const cleaning = /reinig|clean|putz/i.test(teamIndustry || "reinigung");
    if (names.length === 1) return isMe(people[0]) ? tr("home.liveYouHere") : tr(cleaning ? "home.liveOneCleans" : "home.liveOneWorks", { name: names[0] });
    const list = names.length > 2 ? tr("home.listMore", { names: names.slice(0, 2).join(", "), n: names.length - 2 }) : names.join(tr("home.and"));
    return tr(cleaning ? "home.liveManyClean" : "home.liveManyWork", { names: list });
  };
  const sliderEntries = bareEntries;
  const activeSiteRecord = siteFilter ? companySites.find((s) => s.name === siteFilter) : undefined;

  // Crew der laufenden Schicht (Stefan, 12.12.2026, 11:08 Uhr;
  // seit 17:59 Uhr nur noch als ZAHL/TEXT in der Karte, keine
  // Bilder mehr): Alle, die GERADE in dieser Schicht arbeiten —
  // live (laufend oder pausiert) am selben Objekt wie die eigene
  // Schicht (ihr Label ist der Objekt-Schlüssel, exakt wie in
  // /api/projects/today). Ich selbst zuerst, dann Inhaber, dann
  // Name. Findet die Zuordnung niemanden (Daten noch unterwegs),
  // stehe mindestens ich selbst in der Liste — meine Schicht läuft ja.
  const shiftCrew = useMemo<ShiftCrewPerson[]>(() => {
    if (!active) return [];
    const siteKey = (active.label || "").trim().toLowerCase();
    const live = teamToday.filter((p) => p.live);
    const atSite = siteKey
      ? live.filter((p) => (p.site || "").trim().toLowerCase() === siteKey)
      : live;
    const pool: ShiftCrewPerson[] =
      atSite.length > 0
        ? atSite
        : [
            {
              name: userName,
              email: userEmail || "",
              avatarUrl: userAvatarUrl,
              isOwner: false,
              live: true,
            },
          ];
    const me = (userEmail || "").toLowerCase();
    return [...pool].sort(
      (a, b) =>
        Number(b.email.toLowerCase() === me && me !== "") - Number(a.email.toLowerCase() === me && me !== "") ||
        Number(b.isOwner) - Number(a.isOwner) ||
        a.name.localeCompare(b.name),
    );
  }, [teamToday, active, userName, userEmail, userAvatarUrl]);

  // Team-Container (Stefan, 12.12.2026, 11:45 Uhr; seit 17:59 Uhr
  // der EINZIGE Ort für fremde Profilbilder im Dashboard): Das
  // GANZE Team als Avatar-Cluster wie auf der Website (überlappende
  // runde Profilbilder); ein Tipp klappt die geordnete
  // Team-Übersicht auf.
  // Liste = Firmen-Mitglieder, angereichert mit Live-Stand von heute.
  const [teamOpen, setTeamOpen] = useState(false);
  const teamAll = useMemo(() => {
    const byEmail = new Map<string, TeamPerson>();
    for (const m of companyMembers) {
      byEmail.set(m.email.toLowerCase(), { name: m.name, email: m.email, avatarUrl: m.avatarUrl, memberRole: m.memberRole });
    }
    for (const p of teamToday) {
      const prev = byEmail.get(p.email.toLowerCase());
      byEmail.set(p.email.toLowerCase(), {
        name: p.name,
        email: p.email,
        avatarUrl: p.avatarUrl || prev?.avatarUrl,
        memberRole: p.memberRole || prev?.memberRole,
        live: p.live,
        site: p.site,
        since: p.since,
        paused: p.paused,
        geo: p.geo,
        nextStart: p.nextStart,
        plannedToday: p.plannedToday,
      });
    }
    return [...byEmail.values()].filter((p) => p.memberRole !== "client");
  }, [companyMembers, teamToday]);

  const quickRows: {
    id: HomeSection | "nachtrag";
    title: string;
    icon: ReactNode;
    tile: string;
    color: string;
    count: number;
  }[] = [
    // Zeit nachtragen ganz oben (13.12.2026): wird oft gebraucht.
    {
      id: "nachtrag",
      title: tr("home.qNachtrag"),
      icon: QUICK_ICONS.absences,
      tile: "bg-primary-faint",
      color: "text-primary",
      count: 0,
    },
    {
      id: "absences",
      title: tr("section.absences"),
      icon: QUICK_ICONS.absences,
      tile: "bg-secondary-soft",
      color: "text-secondary",
      count: counts.absences,
    },
    {
      id: "materials",
      title: tr("section.materials"),
      icon: QUICK_ICONS.materials,
      tile: "bg-primary-faint",
      color: "text-primary",
      count: counts.materials,
    },
    {
      id: "tasks",
      title: tr("section.tasks"),
      icon: QUICK_ICONS.tasks,
      tile: "bg-primary-faint",
      color: "text-primary",
      count: todaysTasks.filter((t) => !taskProgress(t).complete).length,
    },
    {
      id: "forms",
      title: tr("section.forms"),
      icon: QUICK_ICONS.forms,
      tile: "bg-secondary-soft",
      color: "text-secondary",
      count: counts.forms,
    },
    {
      id: "documents",
      title: tr("section.documents"),
      icon: QUICK_ICONS.documents,
      tile: "bg-primary-faint",
      color: "text-primary",
      count: 0,
    },
    {
      id: "devices",
      title: tr("section.devices"),
      icon: QUICK_ICONS.devices,
      tile: "bg-secondary-soft",
      color: "text-secondary",
      count: 0,
    },
    {
      id: "walk",
      title: tr("section.walk"),
      icon: QUICK_ICONS.walk,
      tile: "bg-primary-faint",
      color: "text-primary",
      count: 0,
    },
    ...(isLead
      ? [
          {
            id: "inspections" as HomeSection,
            title: tr("section.inspections"),
            icon: QUICK_ICONS.inspections,
            tile: "bg-secondary-soft",
            color: "text-secondary",
            count: 0,
          },
          {
            id: "contracts" as HomeSection,
            title: tr("section.contracts"),
            icon: QUICK_ICONS.contracts,
            tile: "bg-primary-faint",
            color: "text-primary",
            count: 0,
          },
          {
            id: "invoices" as HomeSection,
            title: tr("section.invoices"),
            icon: QUICK_ICONS.invoices,
            tile: "bg-secondary-soft",
            color: "text-secondary",
            count: 0,
          },
        ]
      : []),
  ];

  // Die Gruppen-Reihe sitzt jetzt oben in der KOPFZEILE (Stefan,
  // 22:54 Uhr) — die grosse Avatar-Reihe unter der Begrüssung ist raus.

  // Aufgaben-Detailseite (Stefan, 22:59 Uhr): eigene grosse Seite
  // je Aufgabe mit allem zum Projekt inkl. Google-Standort.
  if (detailTask) {
    const site = companySites.find((s) => s.name === (detailTask.siteName || detailTask.title));
    return (
      <TaskDetail
        task={detailTask}
        site={site}
        entry={entryFor(detailTask)}
        shifts={shifts}
        isLead={isLead}
        myEmail={userEmail || ""}
        onClose={() => setDetailTask(null)}
        onChanged={() => {
          void (async () => {
            const res = await fetch("/api/tasks", { cache: "no-store" }).catch(() => null);
            if (res?.ok) {
              const d = await res.json();
              const list = (d.tasks || []) as Task[];
              setTasks(list);
              const fresh = list.find((t) => t.id === detailTask.id);
              if (fresh) setDetailTask(fresh);
            }
          })();
        }}
      />
    );
  }

  // Schnellzugriff (13.12.2026): als ruhige Leiste direkt unter der
  // Schicht-Karte, damit Abwesenheit, Nachtrag & Co. nicht untergehen.
  const quickStrip = (
      <nav className="qk" aria-label={tr("home.quickAccess")} data-hscroll>
      {quickRows.map((row) => (
        <button
          key={row.id}
          type="button"
          onClick={() => {
            if (row.id === "nachtrag") {
              onGoTimesheet();
              window.setTimeout(() => window.dispatchEvent(new CustomEvent("schifta:open-nachtrag")), 320);
            } else onNavigate(row.id);
          }}
          className="qk-b"
        >
          <span className="qk-i">
            {QUICK_3D[row.id] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={QUICK_3D[row.id]} alt="" aria-hidden />
            ) : (
              <span className={row.color}><QuickIcon icon={row.icon} /></span>
            )}
            {row.count > 0 && <span className="qk-n">{row.count}</span>}
          </span>
          <span className="qk-t">{QUICK_SHORT[row.id] ? tr(`home.qs.${row.id}`) : row.title}</span>
        </button>
      ))}
      <button type="button" onClick={() => window.dispatchEvent(new Event(KEYS_EVENT))} className="qk-b">
        <span className="qk-i"><span className="text-primary"><KeyIcon size={30} /></span></span>
        <span className="qk-t">Schlüssel</span>
      </button>
    </nav>
  );

  return (
    <div>
      {/* ── Begrüßung: EIN Satz aus dem 500er-Pool (Stefan,
          12.12.2026, 19:22 Uhr), Lage-Erkennung LIVE im Backend
          (/api/greeting), 👋 immer VOR dem Satz. Darunter steht
          NICHTS — kein Name, keine Unterzeile. Spacing bewusst
          ENGER (ruhiger Rhythmus), Laufweite wie im Rest der App
          (tracking-tight). ──── */}
      <div className="flex flex-col items-start">
        {/* Iris + Tagesbericht-Zeile sind RAUS (Stefan, 22:09/22:10
            Uhr): Die Iris sitzt oben in der Kopfzeile neben dem
            Profilbild, der Tagesbericht-Button ist geparkt. Direkt
            unter der Gruppen-Reihe beginnt der Text — die Begrüßung
            deutlich größer (Stefan, 22:07 Uhr). */}
        {/* H1 (Stefan, 12.12.2026, 11:48 Uhr): Laufweite ENGER
            (-0.035em), minimal kleiner (30/38 px) — und die
            winkende Hand als Icon im Apple-/WhatsApp-Stil direkt
            an der Begrüßung (System-Emoji, rendert auf dem iPhone
            exakt wie bei Apple/WhatsApp).
            WAVE-ICON ZUERST (Stefan, 12.12.2026, 19:22 Uhr): Das
            👋 steht IMMER GANZ AM ANFANG der Begrüßung, VOR dem
            Text — nie mehr am Satzende. Der Satz selbst ist EIN
            Satz aus dem Pool von 500 (src/lib/greetings.ts,
            Auswahl nach Lage über /api/greeting).
            ZWEIZEILIG-REGEL (Stefan, 12.12.2026, 14:14 Uhr): Die
            Headline läuft IMMER auf höchstens ZWEI Zeilen, nie
            drei — getragen wird sie von den KURZEN Pool-Sätzen
            (≈ max. 48 Zeichen).
            ELLIPSIS-FIX (Stefan, 12.12.2026, 17:42 Uhr): KEIN
            line-clamp mehr an dieser Headline — Manropes natürliche
            Zeilenhöhe (1,2 × Schriftgröße) ist höher als die enge
            CSS-Zeilenhöhe 1,04; WebKit (iOS) wertet eine voll
            zweizeilige Begrüßung mit line-clamp deshalb als
            Überlauf und hängt ein „…" an (Geräte-Screenshot:
            „… Uhr. 👋 …"), obwohl der Text vollständig in 2 Zeilen
            passt (Produktions-Build, 393 px: Inhalt 67 px in
            2 Zeilen, Clamp-Box nur 62 px). Ohne Clamp rendert die
            Begrüßung vollständig — die 2-Zeilen-Grenze halten die
            kurzen Pool-Sätze. */}
        <TwoLineHeading className="h1-w font-bold leading-[1.08] tracking-[-0.035em]" max={30} maxLg={38}>
          <span aria-hidden className="mr-2 inline-block align-[-0.06em] text-[0.92em]">👋</span>
          {(lang === "de" && greetingText) || greeting(tr)}
        </TwoLineHeading>
        {/* FINAL (Stefan, 16:38 Uhr): Unter der Begrüßung steht NICHTS —
            kein Name, keine Unterzeile. Der Name steht nur im Kopf. */}
      </div>
      {/* Desktop: neue Nachrichten stehen hier, unter der Begrüßung. */}
      <div id="home-notices" className="hidden lg:block lg:[&>div]:mt-6" />
      {/* Schnellzugriff ganz nach oben (Stefan, 14.12.2026, 00:42 Uhr):
          der wichtigste Weg in Abwesenheit, Nachtrag, Material, Aufgaben. */}
      {/* Gearbeitete Zeit ganz oben (Stefan, 14.12.2026, 22:13 Uhr):
          Heute und Woche groß, danach Schicht, Aufgaben, Schnellzugriffe. */}
      {startSlot && (() => {
        const now = Date.now();
        const d0 = new Date(); d0.setHours(0, 0, 0, 0);
        const dayFrom = d0.getTime();
        const wd = (d0.getDay() + 6) % 7;
        const weekFrom = dayFrom - wd * 86400000;
        const mine = shifts.filter((s) => !s.userEmail || !userEmail || s.userEmail.toLowerCase() === userEmail.toLowerCase());
        const today = rangeTimes(mine, dayFrom, dayFrom + 86400000, now).net;
        const week = rangeTimes(mine, weekFrom, weekFrom + 7 * 86400000, now).net;
        return (
          <div className="wk-sum mt-5" aria-label="Gearbeitete Zeit">
            <div>
              <p className="wk-n">{formatDuration(today)}</p>
              <p className="wk-l">Heute</p>
            </div>
            <div>
              <p className="wk-n">{formatDuration(week)}</p>
              <p className="wk-l">Diese Woche</p>
            </div>
          </div>
        );
      })()}

      {/* ── Paket ki (13.12.2026): Plan mit KI erstellen (Admin, Plus) und
          der verteilte Plan (Admin: Zusagen/Wünsche, Team: „Dein Plan"). */}

      {/* ── Standort-Banner (Stefan, 22:59 Uhr): Ist ein PROJEKT
          gewählt, steht ganz oben ein BREITER, FLACHER Container mit
          dem Standort (Google-Karte) — für Mitarbeiter wie Admin
          jederzeit sichtbar. Per X wegklickbar; weggeklickt wandert
          er als schmale Zeile ans ENDE des Orchestrierungs-Panels. */}
      {siteFilter && activeSiteRecord && !bannerHidden && !(startSlot && displayActive) && (
        <section className="relative mt-6 overflow-hidden rounded-card bg-white card-soft" aria-label={tr("home.siteName", { name: activeSiteRecord.name })}>
          <GoogleMap
            markers={[{ id: activeSiteRecord.id, lat: activeSiteRecord.lat, lng: activeSiteRecord.lng, label: activeSiteRecord.name, sub: activeSiteRecord.address }]}
            height={128}
          />
          <button
            type="button"
            aria-label="Standort-Karte ausblenden"
            onClick={() => {
              setBannerHidden(true);
              try {
                window.localStorage.setItem(`schifta:site-banner:${siteFilter}`, "hide");
              } catch { /* ignore */ }
            }}
            className="map-ctrl absolute left-2.5 top-2.5 z-20"
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
          <p className="flex items-center gap-2 px-4 py-2.5 text-[14px] font-semibold">
            <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden className="shrink-0">
              <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Z" fill="#EA4335" />
              <circle cx="12" cy="9" r="2.6" fill="#fff" />
            </svg>
            <span className="truncate">
              {activeSiteRecord.name}
              {activeSiteRecord.address ? <span className="font-medium text-soft"> · {activeSiteRecord.address}</span> : null}
            </span>
          </p>
        </section>
      )}

      {/* ── „Los geht's"-Karte (11.12.2026): nur solange das Konto keine
          Firma hat — KEIN Auto-Popup; das Typeform-Sheet öffnet erst
          per Tipp. ─────────────────────────────────────────────────── */}
      {company === null &&
        pendingInvites.map((inv) => (
          <section key={inv.token} className="mt-6 rounded-card bg-white p-5 card-soft" aria-label={tr("home.inviteTo", { company: inv.companyName })}>
            <h3 className="text-section font-bold tracking-tight">{tr("home.invited")}</h3>
            <p className="mt-1.5 text-[15px] font-medium leading-snug text-soft">
              {tr("home.inviteLine1", { name: inv.inviterName })} <strong className="font-bold text-ink">{inv.companyName}</strong>{" "}
              {tr("home.inviteLine2", { role: inv.role === "client" ? tr("role.client") : inv.role === "admin" ? tr("role.admin") : tr("role.worker") })}
            </p>
            <button
              type="button"
              onClick={() => void acceptPendingInvite(inv.token)}
              disabled={Boolean(inviteBusy)}
              className="mt-4 w-full rounded-full bg-ink px-5 py-3 text-base font-bold text-paper transition hover:opacity-90 disabled:opacity-60"
            >
              {inviteBusy === inv.token ? tr("settings.oneMoment") : tr("home.join", { company: inv.companyName })}
            </button>
            {inviteError && (
              <p role="alert" className="mt-3 text-[14px] font-medium leading-snug text-danger">
                {inviteError}
              </p>
            )}
          </section>
        ))}
      {company === null && (
        <section className="mt-6 rounded-card p-5 card-soft">
          <h3 className="text-section font-bold tracking-tight">{pendingInvites.length > 0 ? tr("home.or") : tr("home.letsGo")}</h3>
          <div className="mt-4 flex flex-col gap-2">
            <button
              onClick={() => setSetupMode("create")}
              className="w-full rounded-full bg-ink px-5 py-3 text-base font-semibold text-paper transition hover:opacity-90"
            >
              {tr("home.createCompany")}
            </button>
            <button
              onClick={() => setSetupMode("join")}
              className="w-full rounded-full bg-white px-5 py-3 text-base font-semibold card-soft transition hover:bg-fill"
            >
              {tr("home.useInvite")}
            </button>
          </div>
        </section>
      )}
      {/* Erste Schritte des Admins (13.12.2026): solange Objekt,
          Mitarbeiter oder Übernahme fehlen — aus echten Daten erledigt. */}
      {isLead && company && (
        <>
          <FirstSteps
            sites={companySites.length}
            workers={companyMembers.filter((m) => (m.memberRole || "worker") !== "client").length}
          />
        </>
      )}
      <ImportWizardHost />
      {company === undefined && !knownCompany && !onboardingLater && <div className="fs-root fs-wait" aria-hidden />}
      {setupStarted && !onboardingLater && (
        <FirstSetup
          userName={userName}
          onDone={() => {
            setSetupStarted(false);
            setOnboardingLater(true);
          }}
        />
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
      {startSlot && <div className="mt-4">{startSlot}</div>}
      {startSlot && <div className="home-qk mt-4">{quickStrip}</div>}
      {startSlot && !isLead && (() => {
        const briefSite = siteFilter || todaysTasks.find((t) => t.siteName)?.siteName || todaysEntries.find((e) => e.label)?.label || "";
        return briefSite ? <SiteBriefing site={briefSite} /> : null;
      })()}
      {startSlot && <EarningsCard hideForLead />}
      {!startSlot && displayActive && (
        <section
          className="person-card mt-6 flex w-full flex-col rounded-card bg-white p-5 text-left card-soft"
          aria-label="Laufende Schicht"
        >
          <span className="min-w-0 w-full">
            {/* Statuszeile + DIREKTE AKTIONEN oben rechts (Stefan,
                12.12.2026, 19:46 Uhr): Pause/Fortsetzen und Beenden
                sitzen direkt in der Karte — ohne die Uhr-Ansicht zu
                öffnen. Beenden öffnet erst den nativen Bestätigungs-
                Dialog (NativeConfirm); Abbruch lässt die Schicht
                unverändert weiterlaufen. */}
            <span className="flex items-center gap-2 text-[14px] font-semibold tracking-tight text-soft">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${displayActive.status === "paused" ? "bg-pause" : "animate-pulse bg-live"}`} aria-hidden />
              {displayActive.status === "paused" ? tr("shift.onBreak") : tr("shift.running")}
              <span className="ml-auto flex shrink-0 items-center gap-1.5">
                {displayActive.status === "running" ? (
                  <button
                    type="button"
                    onClick={() => void cardAct("pause")}
                    disabled={cardBusy !== null}
                    aria-label={tr("shift.pause")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-fill px-3 py-1.5 text-[14px] font-bold text-ink transition hover:bg-line/60 active:scale-95 disabled:opacity-50"
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                      <rect x="6" y="5" width="4" height="14" rx="1.4" />
                      <rect x="14" y="5" width="4" height="14" rx="1.4" />
                    </svg>
                    {tr("shift.pause")}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void cardAct("resume")}
                    disabled={cardBusy !== null}
                    aria-label={tr("shift.resumeAria")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-fill px-3 py-1.5 text-[14px] font-bold text-ink transition hover:bg-line/60 active:scale-95 disabled:opacity-50"
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                      <path d="M8 5.5v13a1 1 0 0 0 1.52.86l11-6.5a1 1 0 0 0 0-1.72l-11-6.5A1 1 0 0 0 8 5.5Z" />
                    </svg>
                    {tr("shift.resume")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmStop(true)}
                  disabled={cardBusy !== null}
                  aria-label={tr("shift.endShift")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-fill px-3 py-1.5 text-[14px] font-bold text-ink transition hover:bg-line/60 active:scale-95 disabled:opacity-50"
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                    <rect x="6" y="6" width="12" height="12" rx="2" />
                  </svg>
                  {tr("shift.end")}
                </button>
              </span>
            </span>
            <button
              type="button"
              onClick={onGoTimesheet}
              className="mt-1.5 block w-full text-left"
              aria-label="Schicht öffnen"
            >
              <span className="block text-[21px] font-bold leading-[1.08] tracking-tight">
                {displayActive.label || tr("shift.shift")}
              </span>
              {/* Fetter LIVE-TIMER (Stefan, 12.12.2026, 11:06 Uhr):
                  die laufende Zeit groß/fett und sekündlich mitzählend
                  direkt in dieser Karte — eigene Komponente mit eigenem
                  1-s-Takt, damit nicht die ganze Home neu rendert. */}
              <LiveShiftTimer shift={displayActive} />
            </button>
            {/* Crew + Öffnen in EINER Zeile (Stefan, 12.12.2026,
                14:14 Uhr): Die „Öffnen"-Pille sitzt RECHTS HÖHER —
                auf Höhe der Crew-Zeile, direkt unter dem Beginn-Chip
                — nicht mehr ganz unten am Kartenende.
                AVATAR-LOGIK NEU (Stefan, 12.12.2026, 17:59 Uhr):
                KEINE Profilbilder mehr in dieser Karte — wer gerade
                in der Schicht ist, steht nur als TEXT („2 gerade in
                der Schicht"); fremde Profilbilder gibt es im
                Dashboard nur noch im Team-Container. */}
            <span className="mt-3.5 flex w-full items-center justify-between gap-3">
            {shiftCrew.length > 0 && (
              <span
                className="min-w-0 truncate text-[14px] font-semibold text-soft"
                title={tr("home.crewTitle", { names: shiftCrew.map((p) => p.name).join(", ") })}
              >
                {shiftCrew.length === 1 ? tr("home.onlyYou") : tr("home.nInShift", { n: shiftCrew.length })}
              </span>
            )}
            <button
              type="button"
              onClick={onGoTimesheet}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-[14px] font-bold text-white transition active:scale-95"
            >
              Öffnen
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </button>
            </span>
            {cardHint && (
              <span className="mt-3 block text-[14px] font-semibold text-[#c81e1e]">{cardHint}</span>
            )}
          </span>
          <NativeConfirm
            open={confirmStop}
            title="Schicht beenden?"
            message="Die laufende Schicht wird beendet und gespeichert."
            confirmLabel="Beenden"
            cancelLabel="Abbrechen"
            destructive
            busy={cardBusy === "stop"}
            onCancel={() => setConfirmStop(false)}
            onConfirm={() => {
              setConfirmStop(false);
              void cardAct("stop");
            }}
          />
        </section>
      )}
      {/* Paket ki: Übergabe vom letzten Einsatz am selben Objekt, bis gelesen. */}
      {displayActive?.label && <HandoverNotes site={displayActive.label} />}
      {!startSlot && quickStrip}
      {/* ── Nächste Schicht (Stefan, 12.12.2026, 14:14/14:15 Uhr):
          Solange keine Schicht läuft, steht hier die nächste
          anstehende — mit Startzeit, Projekt und dem GENAUEN
          Standort des Objekts: Karte + Adresse als ein antippbares
          Element, das Google Maps mit dem Ziel öffnet (Route). */}
      {!startSlot && !displayActive && nextEntry && (
        <section className="person-card mt-6 rounded-card bg-white p-5 card-soft" aria-label={tr("home.nextShift")}>
          <span className="flex items-center gap-2 text-[14px] font-semibold tracking-tight text-soft">
            <span className="h-2.5 w-2.5 rounded-full bg-primary" aria-hidden />
            {tr("home.nextShift")}
            <span className="ml-auto shrink-0 rounded-full px-2.5 py-1 text-[14px] font-bold tg tg-blue">
              {dayLabelFor(nextEntry.date, tr, locale)}
            </span>
          </span>
          <div className="mt-3.5">
            <ObjectHead
              name={nextSite?.name || nextEntry.label || nextEntry.title}
              size={60}
              titleClass="text-[21px]"
              sub={
                <span className="tabular-nums">
                  {windowLabel(nextEntry, tr)}
                  {nextEntry.label && nextEntry.title !== nextEntry.label ? `, ${nextEntry.title}` : ""}
                </span>
              }
            />
          </div>
          {nextSite && (
            <div className="mt-4 overflow-hidden rounded-2xl bg-fill">
              {/* Karte bedienbar (Zoom, Google-Zeichen); die Route-Zeile
                  darunter öffnet die Route — kein Link um die Karte mehr. */}
              <GoogleMap
                markers={[{ id: nextSite.id, lat: nextSite.lat, lng: nextSite.lng, label: nextSite.name, sub: nextSite.address }]}
                height={130}
              />
              <a
                href={mapsRouteUrl(nextSite)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 px-4 py-3 transition active:opacity-70"
                aria-label={tr("home.routeAria", { name: nextSite.name })}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden className="shrink-0">
                  <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Z" fill="#EA4335" />
                  <circle cx="12" cy="9" r="2.6" fill="#fff" />
                </svg>
                <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold">
                  {nextSite.address || nextSite.name}
                </span>
                <span className="shrink-0 text-[14.5px] font-bold text-primary">{tr("home.route")} →</span>
              </a>
            </div>
          )}
        </section>
      )}
      {/* ── Team-Live-Tafel (Team-Paket, 13.12.2026): zu = Cluster +
          eine klare Aussage, auf = je Person EIN Status; Antippen
          öffnet das Personen-Detail mit Karte (nur wo freigegeben).
          Weiter der EINZIGE Ort für fremde Profilbilder im Dashboard. */}
      {/* ── Aufgaben-Slider (Stefan, 22:58 Uhr): Die heutigen
          Aufgaben stehen oben in einem HORIZONTALEN SLIDE-CONTAINER
          — Karten lassen sich seitlich sliden (Snap), je gewähltem
          Projekt gefiltert. Die Kopfzeile („Projekt · N Aufgaben")
          führt per Tipp DIREKT zur Aufgabenliste (Stefan, 22:58). */}
      {/* Einladen ist wichtig (Stefan, 13.12.2026): solange außer dir
          niemand im Team ist, steht die Einladen-Karte im Dashboard. */}
      {company && isLead && companyMembers.filter((m) => m.email !== userEmail && m.memberRole !== "client").length === 0 && (
        <div className="mt-6">
          <InviteCard members={companyMembers} />
        </div>
      )}
      {company && (
        <TasksBoard
          className="mt-6"
          tasks={tasks}
          today={today}
          siteFilter={siteFilter}
          isLead={isLead}
          myEmail={userEmail || ""}
          members={companyMembers}
          onOpen={(t) => setDetailTask(t)}
          onAll={() => onNavigate("tasks")}
        />
      )}
      {/* Aufgaben-Slider entfernt (Stefan, 14.12.2026, 12:20 Uhr): doppelt zur Aufgaben-Karte. */}
      {/* Objekte direkt im Dashboard (Stefan, 14.12.2026, 14:12 Uhr): große Container statt Projektwechsler oben. */}
      {company && (
        <HomeObjects
          isLead={isLead}
          mine={myObjectList}
          onOpenSite={(id) => {
            if (isLead) window.dispatchEvent(new CustomEvent("schifta:open-object", { detail: id }));
            else {
              const site = companySites.find((x) => x.id === id);
              if (site) setDetailProject(site);
            }
          }}
          onAll={() => window.dispatchEvent(new CustomEvent("schifta:open-object", { detail: "" }))}
        />
      )}


      {/* Reihenfolge Dashboard 2.0 (Stefan, 14.12.2026, 00:33 Uhr):
          1 Begrüßung · 2 Erste Schritte (nur solange offen) · 3 Schicht
          als einzige Hauptaktion · 4 heutige Aufgaben · 5 Team live ·
          6 verteilter Plan · 7 Objekte (Desktop) · 8 Deine KIs ·
          9 Plan mit KI · danach die Übersicht. */}
      {isLead && teamAll.length > 0 && <TeamLive people={teamAll} isAdmin={isLead} myEmail={userEmail} />}
      {company && <PlanReleaseCard />}
      {/* „Deine KIs"-Karte aus dem Dashboard genommen (Stefan, 14.12.2026: keine unnötigen Container) */}
      {/* Objekt-Tafel und „Plan mit KI"-Karte raus (Stefan, 14.12.2026, 12:20 Uhr):
          Objekte stehen unter „Objekte", die KI im Plus-Menü und im Kalender. */}

      {/* ── Bento-Grid (Desktop): die Container darunter in einem
          ruhigen Raster statt gleichförmigem Stapel — Inhalte
          bestimmen die Kachelgrößen (globals.css .bento). ─────────── */}
      <div className="bento">
      {/* ── Admin: Betriebs-Übersicht (11.12.2026) ───────────────────── */}
      {/* Betriebs-Übersicht mit den vier Schnellzugriff-Kacheln raus
          (Stefan, 14.12.2026, 12:20 Uhr): der Schnellzugriff ist die
          Icon-Leiste oben. */}

      {/* ── Stundenzettel-Karte (getönt, Ring in Primär) — beim Admin nur,
          wenn er selbst im Einsatz ist oder heute eine eigene
          Schicht hat; als Bereich bleibt der Stundenzettel bestehen. ── */}
      {(!isLead || active || hasOwnShiftToday) && (
      <button
        onClick={onGoTimesheet}
        className="bento-half mt-6 flex w-full items-center gap-4 rounded-card bg-white p-5 text-left card-soft transition hover:opacity-90"
        aria-label={tr("home.toTimesheet")}
      >
        {/* Ruhige Zeitkarte (Stefan, 13.12.2026, IMG_3028): keine
            blaue Tönung, kein Etikett „IST / SOLL", kein Kreis-Pfeil —
            dieselbe Fläche wie die Team-Karte. Der Ring erscheint nur,
            wenn es ein Soll gibt, gegen das gezählt wird. */}
        {monthSollMs > 0 && <CalmRing frac={monthIstMs / monthSollMs} pct={ringPct} />}
        <span className="min-w-0 flex-1">
          <span className="block text-[17px] font-bold tabular-nums leading-snug tracking-tight">
            {fmtHM(monthIstMs)} <span className="text-[15px] font-semibold text-soft">{tr("home.inMonth", { month: monthName })}</span>
          </span>
          <span className="mt-0.5 block text-[14px] font-medium tabular-nums leading-snug text-soft">
            {monthSollMs > 0
              ? tr("home.targetLeft", { target: fmtHM(monthSollMs), left: fmtHM(Math.max(0, monthSollMs - monthIstMs)) })
              : tr("home.seeTimesheet")}
          </span>
        </span>
        <span className="shrink-0 text-soft" aria-hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </span>
      </button>
      )}

      </div>

      {/* ── Weggeklicktes Standort-Banner (Stefan, 22:59 Uhr): Es
          wandert ans ENDE des Orchestrierungs-Panels — als schmale
          Zeile, per Tipp wieder einblendbar. ─────────────────────── */}
      {siteFilter && activeSiteRecord && bannerHidden && (
        <button
          type="button"
          onClick={() => {
            setBannerHidden(false);
            try {
              window.localStorage.removeItem(`schifta:site-banner:${siteFilter}`);
            } catch { /* ignore */ }
          }}
          className="mt-6 flex w-full items-center gap-2.5 rounded-card bg-white px-4 py-3 text-left card-soft transition hover:bg-fill"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden className="shrink-0">
            <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Z" fill="#EA4335" />
            <circle cx="12" cy="9" r="2.6" fill="#fff" />
          </svg>
          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">
            {tr("home.siteName", { name: activeSiteRecord.name })}
            {activeSiteRecord.address ? <span className="font-medium text-soft"> · {activeSiteRecord.address}</span> : null}
          </span>
          <span className="shrink-0 text-[14px] font-semibold text-primary">{tr("home.show")}</span>
        </button>
      )}

      {/* ── Festag-Entscheidungen ────────────────────────────────────── */}
      {isLead && festag && SHOW_DEMO_DECISIONS_OR_LIVE(festag.mode) && festag.decisions.length > 0 && (
        <section className="mt-10">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-section font-bold tracking-tight">{tr("home.openDecisions")}</h3>
            {festag.mode === "demo" && (
              <span className="shrink-0 rounded-full bg-fill px-2.5 py-1 text-[14px] font-semibold text-soft">
                Demo
              </span>
            )}
          </div>
          <div className="mt-3 flex flex-col gap-3">
            {festag.decisions.map((d) => (
              <article key={d.id} className="rounded-card bg-white p-5 card-soft">
                {/* Entscheidung (Stefan, 13.12.2026): nur die Frage, sie
                    bricht dicht um; darunter Projekt und Frist als
                    Kapseln, kein kleiner Fließtext. */}
                <h4 className="text-[19px] font-bold leading-[1.12] tracking-tight">{d.title}</h4>
                <span className="mt-2.5 flex flex-wrap gap-1.5">
                  {d.dueLabel && (
                    <span className="rounded-full px-2.5 py-1 text-[14px] font-semibold tg tg-red">{d.dueLabel}</span>
                  )}
                  {d.project && (
                    <span className="rounded-full bg-ink/[0.06] px-2.5 py-1 text-[14px] font-semibold text-soft dark:bg-white/10">
                      {d.project}
                    </span>
                  )}
                </span>
                <a
                  href={d.url}
                  target="_blank"
                  rel="noreferrer"
                  className="press mt-4 inline-flex h-11 items-center rounded-full bg-ink px-6 text-[15px] font-semibold text-paper transition hover:opacity-90"
                >
                  {tr("home.decide")}
                </a>
              </article>
            ))}
          </div>
        </section>
      )}
      {/* ── Projekt-Details (Stefan, 12.12.2026, 11:42 Uhr):
          Fakten zum Projekt + wer heute da ist + offene Aufgaben;
          „Ansehen" schaltet das Dashboard auf dieses Projekt. */}
      <Sheet open={detailProject !== null} onClose={() => setDetailProject(null)} label={tr("home.projectDetails")} size="lg">
        {detailProject && (() => {
          const site = detailProject;
          const client = companyMembers.find((m) => site.clientEmail && m.email.toLowerCase() === site.clientEmail.toLowerCase());
          const clientLabel = client?.name || site.clientEmail || company?.name || "—";
          const crew = teamToday.filter((p) => p.site === site.name);
          const siteTasks = todaysTasks.filter((t) => t.siteName === site.name);
          return (
            <div className="px-1 pb-2">
              <p className="text-[21px] font-extrabold tracking-tight">{site.name}</p>
              <div className="mt-4 flex flex-col gap-3">
                <p className="flex items-baseline justify-between gap-3">
                  <span className="text-[14px] font-semibold text-soft">{tr("settings.location")}</span>
                  <span className="text-right text-[15px] font-bold">
                    {site.address || tr("home.addressSaved")}
                    {" "}
                    <a href={osmPointUrl(site.lat, site.lng)} target="_blank" rel="noreferrer" className="font-semibold text-primary underline-offset-2 hover:underline">
                      {tr("home.map")}
                    </a>
                  </span>
                </p>
                <p className="flex items-baseline justify-between gap-3">
                  <span className="text-[14px] font-semibold text-soft">{tr("home.clientLabel")}</span>
                  <span className="text-right text-[15px] font-bold">{clientLabel}</span>
                </p>
                <p className="flex items-baseline justify-between gap-3">
                  <span className="text-[14px] font-semibold text-soft">{tr("home.radius")}</span>
                  <span className="text-right text-[15px] font-bold tabular-nums">{site.radiusM} m</span>
                </p>
                <p className="flex items-baseline justify-between gap-3">
                  <span className="text-[14px] font-semibold text-soft">{tr("home.onSiteToday")}</span>
                  <span className="text-right text-[15px] font-bold">{crew.length > 0 ? crew.map((p) => p.name).join(", ") : tr("home.nobodyYet")}</span>
                </p>
                {(() => {
                  const mine = myObjectList.find((x) => x.site.id === site.id);
                  if (!mine || isLead) return null;
                  return (
                    <>
                      <p className="flex items-baseline justify-between gap-3">
                        <span className="text-[14px] font-semibold text-soft">{tr("home.yourNext")}</span>
                        <span className="text-right text-[15px] font-bold">{mine.next ? nextLabel(mine.next) : tr("home.nonePlanned")}</span>
                      </p>
                      <p className="flex items-baseline justify-between gap-3">
                        <span className="text-[14px] font-semibold text-soft">{tr("home.yourHoursMonth")}</span>
                        <span className="text-right text-[15px] font-bold tabular-nums">{hm(mine.monthMs)}</span>
                      </p>
                    </>
                  );
                })()}
                <p className="flex items-baseline justify-between gap-3">
                  <span className="text-[14px] font-semibold text-soft">{tr("home.tasksToday")}</span>
                  <span className="text-right text-[15px] font-bold tabular-nums">{siteTasks.length}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveSite(site.name);
                  setDetailProject(null);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="mt-6 w-full rounded-full bg-ink py-3 text-base font-bold text-paper transition hover:opacity-90 active:scale-[0.99]"
              >
                {tr("home.viewProject")}
              </button>
            </div>
          );
        })()}
      </Sheet>

      {/* ── Belohnungen (Stefan, 12.12.2026, 11:40 Uhr): Das
          Belohnungssystem steht WEIT UNTEN im Dashboard — dafür
          präsenter als vorher: grosse Karte mit Pokal-Icon, Coins
          gross und fett, Level + Fortschritt klar lesbar. */}
      {isLead && gameInfo && SHOW_STARTER && (
        <button
          type="button"
          onClick={() => onNavigate("fortschritt")}
          className="mt-10 flex w-full items-center gap-4 rounded-card bg-secondary-soft p-5 text-left card-soft transition hover:ring-secondary/40"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons3d/pokal.png" alt="" aria-hidden className="h-14 w-14 shrink-0 object-contain" />
          <span className="min-w-0 flex-1">
            <span className="block text-[22px] font-bold leading-tight tracking-tight">{gameInfo.levelName}</span>
            <span className="mt-0.5 block text-[15px] font-semibold">
              {gameInfo.balance === 1 ? tr("home.point1") : tr("home.points", { n: gameInfo.balance })}
            </span>
            <span className="mt-2.5 block h-2.5 overflow-hidden rounded-full bg-white">
              <span
                className="block h-full w-full origin-left rounded-full bg-secondary transition-transform duration-700"
                style={{ transform: `scaleX(${gameInfo.progress})` }}
              />
            </span>
            <span className="mt-1.5 block text-[14.5px] font-medium">
              {gameInfo.nextName ? tr("home.pointsToNext", { n: gameInfo.toGo, name: gameInfo.nextName }) : tr("home.topLevel")}
            </span>
          </span>
          <span aria-hidden className="shrink-0 text-[20px] text-secondary">›</span>
        </button>
      )}
    </div>
  );
}
