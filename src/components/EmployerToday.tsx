"use client";

import Avatar from "./Avatar";
import LiveDot from "./LiveDot";
import { useEffect, useState } from "react";
import { getActiveSite, SITE_EVENT } from "@/lib/site-context";
import { roleBadgeLabel } from "@/lib/rolebadge";
import { formatDuration } from "@/lib/types";
import DeviationsToday from "./Deviations";
import RoleBadge from "./RoleBadge";

/**
 * Arbeitgeber-Start: der Blick des Admins auf heute — wer ist da,
 * wer fehlt noch, was ist offen. Große, ruhige Elemente, keine
 * Kleinsttexte: drei Kennzahlen, eine Zeile pro Person, danach die
 * offenen Aufgaben des Teams. Daten: /api/admin/overview.
 */

type OpenTask = { id: string; title: string; date: string; dueTime?: string; siteName?: string; done: number; total: number };
type Member = {
  name: string;
  email: string;
  avatarUrl?: string;
  role: string;
  memberRole?: string;
  active: {
    status: string;
    startAt: string;
    label?: string;
    breakMinutes?: number;
    breakStartedAt?: string;
    /** Start-Standort + Objekt-Abgleich (Bündel 11). */
    startGeo?: { lat: number; lng: number };
    site?: { name: string; address?: string; distanceM: number; radiusM: number; within: boolean };
  } | null;
  todayShifts: {
    startAt: string;
    endAt?: string;
    status: string;
    label?: string;
    breakMinutes?: number;
    geoFlag?: { siteName: string; distanceM: number; radiusM: number; at: "start" | "stop" };
  }[];
  todayPlan: { startTime: string; endTime?: string; title: string; label?: string }[];
  openTasks: OpenTask[];
};
type PlanToday = {
  planId: string;
  siteName: string;
  title: string;
  assigneeName: string;
  startTime?: string;
  done: number;
  total: number;
  complete: boolean;
};
type Overview = {
  members: Member[];
  summary: { total: number; present: number; expectedNow?: number; plannedToday: number; openTasks: number };
  plansToday?: PlanToday[];
  company: { id: string; name: string; inviteCode: string; ownerEmail?: string; industry?: string } | null;
};

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}
function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function dateLabel(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}

/** Zustandszeile einer Person für heute — ein Satz, keine Kleinsttexte.
    Der Ton steuert die Statusfarbe des Punktes: läuft = Grün (pulsierend),
    Pause = Amber, fertig = Grün, geplant/offen = Grau. */
function memberState(m: Member): { text: string; tone: "running" | "paused" | "done" | "idle" } {
  // Pausenzeit heute als eigene Größe — sie steht immer sichtbar neben
  // dem Zustand, statt in der Arbeitszeit unterzugehen (Bündel 3).
  const breakMin =
    (m.active?.breakMinutes || 0) +
    m.todayShifts.filter((s) => s.status === "done").reduce((sum, s) => sum + (s.breakMinutes || 0), 0);
  const breakSuffix = breakMin > 0 ? ` · Pause ${formatDuration(breakMin * 60000)}` : "";
  if (m.active) {
    // Standort des Start-Starts (Bündel 11): Objekt + Entfernung, wenn
    // der Start einem Objekt zugeordnet ist — sonst „Standort ✓".
    const geoSuffix = m.active.site
      ? ` · ${m.active.site.name} · ${m.active.site.distanceM} m${m.active.site.within ? "" : " (außerhalb)"}`
      : m.active.startGeo
        ? " · Standort ✓"
        : "";
    return {
      text:
        m.active.status === "paused"
          ? `In Pause seit ${m.active.breakStartedAt ? timeLabel(m.active.breakStartedAt) : timeLabel(m.active.startAt)} Uhr${breakSuffix}`
          : `Schicht läuft seit ${timeLabel(m.active.startAt)} Uhr${m.active.label ? ` · ${m.active.label}` : ""}${geoSuffix}${breakSuffix}`,
      tone: m.active.status === "paused" ? "paused" : "running",
    };
  }
  const flagged = m.todayShifts.find((s) => s.geoFlag);
  if (flagged?.geoFlag) {
    const running = m.todayShifts.find((s) => s.status === "running" || s.status === "paused");
    return {
      text: `${running ? `Schicht läuft seit ${timeLabel(running.startAt)} Uhr` : "Heute gestartet"} · ${flagged.geoFlag.distanceM} m von „${flagged.geoFlag.siteName}"`,
      tone: running ? "running" : "done",
    };
  }
  const done = m.todayShifts.filter((s) => s.status === "done");
  if (done.length) {
    const last = done[done.length - 1];
    return { text: `Fertig · ${timeLabel(last.startAt)}–${last.endAt ? timeLabel(last.endAt) : "…"} Uhr${breakSuffix}`, tone: "done" };
  }
  if (m.todayPlan.length) {
    const p = m.todayPlan[0];
    return {
      text: `Geplant ${p.startTime}${p.endTime ? `–${p.endTime}` : ""} Uhr · ${p.title}`,
      tone: "idle",
    };
  }
  return { text: "Heute nichts geplant", tone: "idle" };
}

/**
 * Schicht-Erinnerung (Automation 9.5): Geplanter Start ist seit mehr
 * als 10 Minuten vorbei, aber es gibt keinen Start — ein ruhiger
 * Hinweis in der App, kein Push, keine Mail.
 */
function lateHint(m: Member, reminderOn: boolean): string | null {
  if (!reminderOn || m.active || m.todayShifts.length > 0 || !m.todayPlan.length) return null;
  const p = m.todayPlan[0];
  const [h, min] = p.startTime.split(":").map(Number);
  const start = new Date();
  start.setHours(h || 0, min || 0, 0, 0);
  const lateMin = Math.floor((Date.now() - start.getTime()) / 60000);
  if (lateMin < 10) return null;
  return `Nicht im Einsatz · Plan ${p.startTime} Uhr`;
}

const TONE_DOT: Record<string, string> = {
  running: "animate-pulse bg-live",
  paused: "bg-pause",
  done: "bg-live",
  idle: "bg-line",
};

export default function EmployerToday({ onGoTeam, onOpenTasks }: { onGoTeam?: () => void; onOpenTasks?: () => void }) {
  const [data, setData] = useState<Overview | null>(null);
  const [reminderOn, setReminderOn] = useState(true);
  const [openApprovals, setOpenApprovals] = useState(0);
  const [lastInspection, setLastInspection] = useState<{ site: string; byName: string; at: string } | null>(null);
  // Geräte-Wartung (Bündel 10): fällige/baldige Geräte als Hinweis.
  const [dueDevices, setDueDevices] = useState<{ name: string; due: string; siteName?: string }[]>([]);
  // Verfügbarkeiten heute/morgen + Bedarfs-Deckung (Integrationsplan
  // Phase 1, Dashboard-Karte).
  const [avail, setAvail] = useState<{
    days: string[];
    people: { name: string; email: string; days: { date: string; status: string; absenceKind?: string }[] }[];
    coverage: { date: string; siteName: string; startTime: string; endTime: string; needed: number; filled: number }[];
  } | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      // PERFORMANCE (Stefan, 23:04 Uhr): Die sechs Requests liefen
      // SERIELL hintereinander (Wasserfall = Summe aller Latenzen).
      // Jetzt PARALLEL — die Ansicht wartet nur noch auf den
      // langsamsten einzelnen Request statt auf alle nacheinander.
      const get = (url: string) => fetch(url, { cache: "no-store" }).catch(() => null);
      const [res, auto, times, insp, av, dev] = await Promise.all([
        get("/api/admin/overview"),
        get("/api/automations"),
        get("/api/admin/times"),
        get("/api/inspections"),
        get("/api/admin/availability-overview"),
        get("/api/devices"),
      ]);
      if (!alive) return;
      if (res?.ok) setData(await res.json());
      if (auto?.ok) {
        const d = await auto.json();
        setReminderOn(d.automations?.shiftReminder !== false);
      }
      // Module des Heute-Dashboards: offene Freigaben + letzte Kontrolle.
      if (times?.ok) {
        const d = await times.json();
        setOpenApprovals((d.times || []).filter((t: { approval?: unknown }) => !t.approval).length);
      }
      if (insp?.ok) {
        const d = await insp.json();
        const first = (d.inspections || [])[0];
        if (first) setLastInspection({ site: first.site, byName: first.byName, at: first.at });
      }
      if (av?.ok) setAvail(await av.json());
      if (dev?.ok) {
        const d = await dev.json();
        setDueDevices(
          (d.devices || [])
            .filter((x: { due: string }) => x.due === "faellig" || x.due === "bald")
            .map((x: { name: string; due: string; siteName?: string }) => ({
              name: x.name,
              due: x.due,
              siteName: x.siteName,
            })),
        );
      }
    };
    void load();
    const refresh = () => void load();
    // Live-Takt der Shell: nur die Live-Übersicht (wer arbeitet gerade)
    // neu holen — die übrigen Module ändern sich selten.
    const tick = () => {
      void (async () => {
        const res = await fetch("/api/admin/overview", { cache: "no-store" }).catch(() => null);
        if (alive && res?.ok) setData(await res.json());
      })();
    };
    window.addEventListener("schifta:live-tick", tick);
    window.addEventListener("schifta:assignments-changed", refresh);
    window.addEventListener("schifta:tasks-changed", refresh);
    return () => {
      alive = false;
      window.removeEventListener("schifta:live-tick", tick);
      window.removeEventListener("schifta:assignments-changed", refresh);
      window.removeEventListener("schifta:tasks-changed", refresh);
    };
  }, []);

  const [openTasksOpen, setOpenTasksOpen] = useState(false);
  // Projekt-Filter aus der Kopfzeile (Stefan, 20:35 Uhr): Ist ein
  // Projekt gewählt, gelten ALLE Kacheln, Listen und Zahlen nur für
  // dieses Projekt — wie bei festag.app der Projektwechsel.
  const [siteFilter, setSiteFilter] = useState("");
  useEffect(() => {
    setSiteFilter(getActiveSite());
    const onChange = (e: Event) => setSiteFilter((e as CustomEvent<string>).detail || "");
    window.addEventListener(SITE_EVENT, onChange);
    return () => window.removeEventListener(SITE_EVENT, onChange);
  }, []);
  if (!data?.company || data.members.length === 0) return null;
  const { members, summary } = data;
  const today = todayStr();
  const atSite = (m: Member) =>
    !siteFilter ||
    m.active?.site?.name === siteFilter ||
    m.active?.label === siteFilter ||
    m.todayPlan.some((p) => (p.label || p.title) === siteFilter) ||
    m.openTasks.some((t) => t.siteName === siteFilter);
  const fMembers = members.filter(atSite);
  const fTasksOf = (m: Member) =>
    siteFilter ? m.openTasks.filter((t) => t.siteName === siteFilter) : m.openTasks;
  const openList = fMembers.flatMap((m) => fTasksOf(m).map((t) => ({ member: m, task: t })));
  // Anwesenheit je Zeitpunkt (Stefan, 20:32 Uhr): „da" = Schicht läuft
  // jetzt; erwartet = frühester Einsatz heute hat schon begonnen.
  const nowHHMM = new Date().toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", hour12: false });
  const presentNow = fMembers.filter((m) => m.active).length;
  const expectedNow = siteFilter
    ? fMembers.filter((m) => {
        if (m.active) return true;
        const starts = m.todayPlan
          .filter((p) => !siteFilter || (p.label || p.title) === siteFilter)
          .map((p) => p.startTime)
          .filter(Boolean)
          .sort();
        return starts.length > 0 && starts[0] <= nowHHMM;
      }).length
    : (summary.expectedNow ?? summary.total);
  const plannedNow = siteFilter
    ? fMembers.filter((m) => m.todayPlan.some((p) => (p.label || p.title) === siteFilter)).length
    : summary.plannedToday;
  const openTasksNow = openList.length;

  return (
    <section className="mt-10">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-section font-bold tracking-tight">Schnellzugriffe</h3>
        {/* „Zum Team →" ist raus (Stefan, 12.12.2026, 11:42 Uhr —
            zusammen mit der Team-Kachel darunter). */}
      </div>

      {/* Kennzahlen als 2×2-BENTO (Stefan, 11.12.2026; Präzisierung
          20:31 Uhr): ECHTE farbige 3D-Icons RECHTS OBEN, Zahl +
          Beschriftung KLEINER und EINHEITLICH LINKS UNTEN. Anwesenheit
          je Zeitpunkt: „x von y da" zählt nur, wer jetzt schon da
          sein muss (gestaffelte Starts). */}
      <div className="mt-5 grid grid-cols-2 gap-3">
        {/* Anwesenheit (Stefan, 12.12.2026, 13:08 Uhr): Die erste
            Kachel war raus und die Zelle leer — das volle 2×2-Raster
            ist wieder da. Anwesenheit als VOLLE Farbfläche
            (Kornblumen-Blau), dunkle Schrift darauf, 3D-Icon frei
            rechts oben, Zahl + Label links unten wie bei allen
            Kacheln. Gezählt wird je Zeitpunkt: da ist, wer jetzt
            schon da sein muss. */}
        <button type="button" onClick={onGoTeam} className="relative min-h-[118px] overflow-hidden rounded-card bg-field p-4 text-left text-inkfix transition hover:brightness-[1.03] active:scale-[0.99]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons3d/team.png" alt="" aria-hidden className="absolute right-3 top-3 h-14 w-14 object-contain" />
          <div className="absolute bottom-4 left-4">
            <p className="text-[26px] font-bold leading-none tabular-nums tracking-tight">{presentNow}</p>
            <p className="mt-1.5 text-[13.5px] font-semibold text-inkfix/70">
              {expectedNow > 0 ? `von ${expectedNow} gerade da` : "gerade da"}
            </p>
          </div>
        </button>
        <div className="relative min-h-[118px] overflow-hidden rounded-card bg-white p-4 card-soft">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons3d/kalender.png" alt="" aria-hidden className="absolute right-3 top-3 h-14 w-14 object-contain" />
          <div className="absolute bottom-4 left-4">
            <p className="text-[26px] font-bold leading-none tabular-nums tracking-tight">{plannedNow}</p>
            <p className="mt-1.5 text-[13.5px] font-semibold text-soft">heute geplant</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpenTasksOpen((v) => !v)}
          aria-expanded={openTasksOpen}
          className="relative min-h-[118px] overflow-hidden rounded-card bg-secondary-soft p-4 text-left"
          title="Offene Aufgaben hier ansehen"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons3d/aufgaben.png" alt="" aria-hidden className="absolute right-3 top-3 h-14 w-14 object-contain" />
          <div className="absolute bottom-4 left-4">
            <p className="text-[26px] font-bold leading-none tabular-nums tracking-tight">{openTasksNow}</p>
            <p className="mt-1.5 flex items-center gap-1 text-[13.5px] font-semibold text-secondary">
              Aufgaben offen
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`transition-transform ${openTasksOpen ? "rotate-180" : ""}`}>
                <path d="M6 9l6 6 6-6" />
              </svg>
            </p>
          </div>
        </button>
        <button type="button" onClick={onGoTeam} className="relative min-h-[118px] overflow-hidden rounded-card bg-white p-4 text-left card-soft">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons3d/freigabe.png" alt="" aria-hidden className="absolute right-3 top-3 h-14 w-14 object-contain" />
          <div className="absolute bottom-4 left-4">
            <p className="text-[26px] font-bold leading-none tabular-nums tracking-tight">{openApprovals}</p>
            <p className="mt-1.5 text-[13.5px] font-semibold text-soft">Zeiten zur Freigabe</p>
          </div>
        </button>
      </div>
      {lastInspection && (
        <p className="mt-3 px-1 text-[14px] font-medium text-soft">
          Letzte Kontrolle: <span className="font-bold text-ink">{lastInspection.site}</span> ·{" "}
          {new Date(lastInspection.at).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" })} ·{" "}
          {lastInspection.byName}
        </p>
      )}

      {/* Offene Aufgaben DIREKT an der Kennzahl (Stefan, 14:21 Uhr;
          Präzisierung 19:37 Uhr): Tippen auf „Aufgaben" zieht die
          heutigen Aufgaben DIREKT DARUNTER auf — weich aufziehend
          (Höhen-Animation), kein Sprung, keine neue Ansicht. */}
      <div
        className={`grid transition-[grid-template-rows] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${openTasksOpen ? "[grid-template-rows:1fr]" : "[grid-template-rows:0fr]"}`}
        aria-hidden={!openTasksOpen}
      >
        <ul className="flex min-h-0 flex-col gap-2 overflow-hidden pt-3">
          {openList.length === 0 && (
            <li className="rounded-card px-5 py-3.5 text-[14.5px] font-medium text-soft card-soft">
              Alles erledigt — keine offenen Aufgaben. Stark!
            </li>
          )}
          {openList.map(({ member, task }) => (
            <li key={task.id} className="flex items-center gap-3 rounded-card bg-white px-4 py-3 card-soft">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-bold tracking-tight">{task.title}</span>
                <span className="mt-0.5 block truncate text-[13px] font-medium text-soft">
                  {member.name} · {task.date === today ? "Heute" : dateLabel(task.date)}
                  {task.dueTime ? ` · bis ${task.dueTime} Uhr` : ""} · {task.done}/{task.total} Bereiche
                </span>
              </span>
              <span className="h-1.5 w-14 shrink-0 overflow-hidden rounded-full bg-fill">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${task.total ? (task.done / task.total) * 100 : 0}%` }} />
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Bedarfs-Deckung (Objekte, keine Personen) — die Verfügbarkeit
          selbst steht jetzt IN den Personen-Karten darunter. */}
      {avail && avail.coverage.length > 0 && (
        <div className="card-soft mt-5 rounded-card bg-white p-5">
          <div>
            <div>
              {avail.coverage.filter((c) => !siteFilter || c.siteName === siteFilter).map((c) => (
                <div key={`${c.date}-${c.siteName}-${c.startTime}`} className="flex items-center gap-3 py-1">
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">
                    {c.siteName} <span className="font-medium text-soft">· {c.startTime}–{c.endTime} Uhr</span>
                  </span>
                  <span className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-fill">
                    <span
                      className={`block h-full rounded-full ${c.filled >= c.needed ? "bg-live" : "bg-primary"}`}
                      style={{ width: `${c.needed ? Math.min(100, (c.filled / c.needed) * 100) : 0}%` }}
                    />
                  </span>
                  <span className="shrink-0 text-[13px] font-bold tabular-nums">
                    {c.filled}/{c.needed}
                  </span>
                </div>
              ))}
              <p className="mt-1.5 text-[12.5px] font-medium text-soft">Besetzung je Bedarf — Soll rechts, Ist als Balken.</p>
            </div>
          </div>
        </div>
      )}

      {/* Personen heute — GEBÜNDELT JE PROJEKT (Stefan, 19:37 Uhr):
          Live-Status und die laufenden Schichten (z. B. Marco) stehen
          nicht mehr lose in der Liste, sondern zusammen in EINEM
          Projekt-Container je Objekt/Projekt. */}
      <div className="mt-8 flex flex-col gap-3">
        {(() => {
          const visible = members.filter(
            (m) => !(data.company?.ownerEmail && m.email.toLowerCase() === data.company.ownerEmail.toLowerCase()),
          );
          const projectOf = (m: Member): string =>
            m.active?.site?.name ||
            (data.plansToday || []).find((p) => p.assigneeName === m.name)?.siteName ||
            data.company?.name ||
            "Team";
          const groups: { name: string; members: Member[] }[] = [];
          for (const m of visible) {
            const key = projectOf(m);
            const g = groups.find((x) => x.name === key);
            if (g) g.members.push(m);
            else groups.push({ name: key, members: [m] });
          }
          return groups.filter((g) => !siteFilter || g.name === siteFilter).map((group) => {
            const liveCount = group.members.filter((m) => m.active).length;
            return (
              <section key={group.name} className="rounded-[26px] bg-white p-4 card-soft">
                {/* Orchestrierungs-Zeile (Stefan, 22:58 Uhr): Tipp auf
                    „Projekt · N Aufgaben" führt DIREKT zur Aufgaben-
                    liste — aufgeklappt und schnell. */}
                <button
                  type="button"
                  onClick={onOpenTasks}
                  className="flex w-full items-center gap-2 px-1 pb-1 text-left"
                  aria-label={`Aufgaben von ${group.name} ansehen`}
                >
                  <span className="min-w-0 flex-1 truncate text-[15.5px] font-bold tracking-tight">{group.name}</span>
                  {liveCount > 0 && (
                    <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-live/10 px-2.5 py-1 text-[12px] font-bold text-live">
                      <LiveDot />
                      {liveCount} im Einsatz
                    </span>
                  )}
                </button>
                {group.members.map((m, i) => {
          const state = memberState(m);
          const late = lateHint(m, reminderOn);
          return (
            <article
              key={m.email}
              className="person-card px-1 py-3"
              style={{ animationDelay: `${Math.min(i, 6) * 70}ms` }}
            >
              <div className="flex items-center gap-2.5">
                <span className="relative shrink-0">
                  <Avatar name={m.name} email={m.email} avatarUrl={m.avatarUrl} size={38} />
                  {state.tone === "running" && (
                    <span className="absolute -bottom-0.5 -right-0.5">
                      <LiveDot />
                    </span>
                  )}
                </span>
                {state.tone !== "running" && (
                  <span className={`h-3 w-3 shrink-0 rounded-full ${TONE_DOT[state.tone]}`} aria-hidden />
                )}
                <span className="min-w-0 truncate text-[17px] font-bold tracking-tight">{m.name}</span>
                <RoleBadge
                  label={roleBadgeLabel({
                    isOwner: Boolean(data.company?.ownerEmail && m.email.toLowerCase() === data.company.ownerEmail),
                    memberRole: m.memberRole,
                    industry: data.company?.industry,
                  })}
                />
                {fTasksOf(m).length > 0 && (
                  <button
                    type="button"
                    onClick={onOpenTasks}
                    className="ml-auto shrink-0 rounded-full bg-fill px-3 py-1 text-[13px] font-semibold text-soft transition hover:bg-line hover:text-ink"
                    aria-label={`${fTasksOf(m).length} offene Aufgaben von ${m.name} ansehen`}
                  >
                    {fTasksOf(m).length} offen
                  </button>
                )}
              </div>
              <p className="mt-1.5 flex items-center gap-1.5 text-[15px] text-soft">
                <span className="truncate">{state.text}</span>
                {(m.active?.site || m.active?.startGeo) && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      m.active?.site
                        ? `${m.active.site.name}${m.active.site.address ? `, ${m.active.site.address}` : ""}`
                        : `${m.active!.startGeo!.lat},${m.active!.startGeo!.lng}`,
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="shrink-0 rounded-full p-1 transition hover:bg-fill"
                    aria-label={`Standort von ${m.name} in Google Maps ansehen`}
                    title="Standort in Google Maps ansehen"
                  >
                    {/* Google-artiges Standort-Zeichen (Pin) */}
                    <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden>
                      <path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Z" fill="#EA4335" />
                      <circle cx="12" cy="9" r="2.6" fill="#fff" />
                    </svg>
                  </a>
                )}
              </p>
              {late && <p className="mt-0.5 truncate text-[15px] font-medium text-warn">{late}</p>}
              {(() => {
                const av = avail?.people.find((p) => p.email.toLowerCase() === m.email.toLowerCase());
                if (!av) return null;
                return (
                  <p className="mt-2 flex flex-wrap gap-1.5">
                    {av.days.map((d) => (
                      <span
                        key={d.date}
                        className={`rounded-full px-2.5 py-1 text-[12px] font-bold ${
                          d.status === "verfuegbar"
                            ? "bg-live/15 text-live"
                            : d.status === "abwesend"
                              ? "bg-danger/10 text-danger"
                              : d.status === "off"
                                ? "bg-fill text-faint"
                                : "bg-paper text-soft"
                        }`}
                      >
                        {d.date === avail!.days[0] ? "Heute" : "Morgen"}:{" "}
                        {d.status === "verfuegbar"
                          ? "verfügbar"
                          : d.status === "abwesend"
                            ? `abwesend${d.absenceKind ? ` (${d.absenceKind})` : ""}`
                            : d.status === "off"
                              ? "nicht verfügbar"
                              : "offen"}
                      </span>
                    ))}
                  </p>
                );
              })()}
            </article>
          );
                })}
              </section>
            );
          });
        })()}
      </div>
      {/* Der Inhaber selbst steht NICHT als Karte hier — sein Name
          steht einmal an der Begrüßung (Stefan, 15:27 Uhr). */}

      {/* Die früheren Modul-Kacheln (Freigaben + letzte Kontrolle)
          sind in das 2×2-Bento oben aufgegangen (16:08 Uhr). */}

      {/* Geräte-Wartung fällig (Bündel 10): ein ruhiger Hinweis. */}
      {dueDevices.length > 0 && (
        <p className="mt-4 rounded-panel bg-pause/10 px-4 py-3 text-[14px] font-semibold text-warn">
          Wartung {dueDevices[0].due === "faellig" ? "überfällig" : "steht an"}: {dueDevices[0].name}
          {dueDevices[0].siteName ? ` · ${dueDevices[0].siteName}` : ""}
          {dueDevices.length > 1 ? ` · +${dueDevices.length - 1} weitere` : ""}
        </p>
      )}

      {/* Plan-Ist-Abgleich (Bündel 8): Soll gegen Ist, kompakt mit Ampel */}
      <DeviationsToday />

      {/* Putzpläne heute — je Objekt, was ansteht und wie weit es ist */}
      {(data.plansToday || []).length > 0 && (
        <>
          <h4 className="mt-10 text-section font-bold tracking-tight">Putzpläne heute</h4>
          <ul className="mt-3 flex flex-col gap-3">
            {(data.plansToday || []).filter((p) => !siteFilter || p.siteName === siteFilter).map((p) => (
              <li key={p.planId} className="rounded-card px-5 py-4 card-soft">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold tracking-tight">{p.siteName}</span>
                  <span className="shrink-0 text-[13px] tabular-nums text-faint">
                    {p.done}/{p.total} Bereiche
                  </span>
                </div>
                <p className="mt-1 text-sm text-soft">
                  {p.title} · {p.assigneeName}
                  {p.startTime ? ` · ab ${p.startTime} Uhr` : ""}
                  {p.complete ? " · erledigt" : ""}
                </p>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-fill">
                  <div
                    className="h-full rounded-full bg-ink transition-all"
                    style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

    </section>
  );
}
