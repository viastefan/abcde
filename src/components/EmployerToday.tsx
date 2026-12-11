"use client";

import { useEffect, useState } from "react";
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

type OpenTask = { id: string; title: string; date: string; dueTime?: string; done: number; total: number };
type Member = {
  name: string;
  email: string;
  role: string;
  memberRole?: string;
  active: {
    status: string;
    startAt: string;
    label?: string;
    breakMinutes?: number;
    breakStartedAt?: string;
    /** Stempel-Standort + Objekt-Abgleich (Bündel 11). */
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
  summary: { total: number; present: number; plannedToday: number; openTasks: number };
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
    // Standort des Start-Stempels (Bündel 11): Objekt + Entfernung, wenn
    // der Stempel einem Objekt zugeordnet ist — sonst „Standort ✓".
    const geoSuffix = m.active.site
      ? ` · ${m.active.site.name} · ${m.active.site.distanceM} m${m.active.site.within ? "" : " (außerhalb)"}`
      : m.active.startGeo
        ? " · Standort ✓"
        : "";
    return {
      text:
        m.active.status === "paused"
          ? `In Pause seit ${m.active.breakStartedAt ? timeLabel(m.active.breakStartedAt) : timeLabel(m.active.startAt)} Uhr${breakSuffix}`
          : `Eingestempelt seit ${timeLabel(m.active.startAt)} Uhr${m.active.label ? ` · ${m.active.label}` : ""}${geoSuffix}${breakSuffix}`,
      tone: m.active.status === "paused" ? "paused" : "running",
    };
  }
  const flagged = m.todayShifts.find((s) => s.geoFlag);
  if (flagged?.geoFlag) {
    const running = m.todayShifts.find((s) => s.status === "running" || s.status === "paused");
    return {
      text: `${running ? `Eingestempelt seit ${timeLabel(running.startAt)} Uhr` : "Heute gestempelt"} · ${flagged.geoFlag.distanceM} m von „${flagged.geoFlag.siteName}"`,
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
 * als 10 Minuten vorbei, aber es gibt keinen Stempel — ein ruhiger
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
  return `Nicht eingestempelt · Plan ${p.startTime} Uhr`;
}

const TONE_DOT: Record<string, string> = {
  running: "animate-pulse bg-live",
  paused: "bg-pause",
  done: "bg-live",
  idle: "bg-line",
};

export default function EmployerToday({ onGoTeam }: { onGoTeam?: () => void }) {
  const [data, setData] = useState<Overview | null>(null);
  const [reminderOn, setReminderOn] = useState(true);
  const [openApprovals, setOpenApprovals] = useState(0);
  const [lastInspection, setLastInspection] = useState<{ site: string; byName: string; at: string } | null>(null);
  // Geräte-Wartung (Bündel 10): fällige/baldige Geräte als Hinweis.
  const [dueDevices, setDueDevices] = useState<{ name: string; due: string; siteName?: string }[]>([]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const res = await fetch("/api/admin/overview", { cache: "no-store" }).catch(() => null);
      if (alive && res?.ok) setData(await res.json());
      const auto = await fetch("/api/automations", { cache: "no-store" }).catch(() => null);
      if (alive && auto?.ok) {
        const d = await auto.json();
        setReminderOn(d.automations?.shiftReminder !== false);
      }
      // Module des Heute-Dashboards: offene Freigaben + letzte Kontrolle.
      const times = await fetch("/api/admin/times", { cache: "no-store" }).catch(() => null);
      if (alive && times?.ok) {
        const d = await times.json();
        setOpenApprovals((d.times || []).filter((t: { approval?: unknown }) => !t.approval).length);
      }
      const insp = await fetch("/api/inspections", { cache: "no-store" }).catch(() => null);
      if (alive && insp?.ok) {
        const d = await insp.json();
        const first = (d.inspections || [])[0];
        if (first) setLastInspection({ site: first.site, byName: first.byName, at: first.at });
      }
      const dev = await fetch("/api/devices", { cache: "no-store" }).catch(() => null);
      if (alive && dev?.ok) {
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
    window.addEventListener("schifta:assignments-changed", refresh);
    window.addEventListener("schifta:tasks-changed", refresh);
    return () => {
      alive = false;
      window.removeEventListener("schifta:assignments-changed", refresh);
      window.removeEventListener("schifta:tasks-changed", refresh);
    };
  }, []);

  if (!data?.company || data.members.length === 0) return null;
  const { members, summary } = data;
  const today = todayStr();
  const openList = members.flatMap((m) => m.openTasks.map((t) => ({ member: m, task: t })));

  return (
    <section className="mt-10">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-section font-bold tracking-tight">Team heute</h3>
        {onGoTeam && (
          <button onClick={onGoTeam} className="shrink-0 text-sm font-semibold text-soft transition hover:text-ink">
            Zum Team →
          </button>
        )}
      </div>

      {/* Kennzahlen — groß und ruhig, als eigene Karte (Heute-Dashboard) */}
      <div className="mt-5 grid grid-cols-3 gap-4 rounded-card bg-white p-5 ring-1 ring-line">
        <div>
          <p className="text-hero font-bold leading-none tabular-nums tracking-tight">
            {summary.present}
            <span className="text-faint">/{summary.total}</span>
          </p>
          <p className="mt-2 text-[15px] font-medium text-soft">sind da</p>
        </div>
        <div>
          <p className="text-hero font-bold leading-none tabular-nums tracking-tight">{summary.plannedToday}</p>
          <p className="mt-2 text-[15px] font-medium text-soft">heute geplant</p>
        </div>
        <div>
          <p className="text-hero font-bold leading-none tabular-nums tracking-tight">{summary.openTasks}</p>
          <p className="mt-2 text-[15px] font-medium text-soft">Aufgaben offen</p>
        </div>
      </div>

      {/* Personen heute — jede Person in eigener Karte mit Rollen-Badge
          (Ansage Stefan, 11.12.2026). */}
      <div className="mt-8 flex flex-col gap-3">
        {members.map((m, i) => {
          const state = memberState(m);
          const late = lateHint(m, reminderOn);
          return (
            <article
              key={m.email}
              className="person-card rounded-card bg-white p-4 ring-1 ring-line"
              style={{ animationDelay: `${Math.min(i, 6) * 70}ms` }}
            >
              <div className="flex items-center gap-2.5">
                <span className={`h-3 w-3 shrink-0 rounded-full ${TONE_DOT[state.tone]}`} aria-hidden />
                <span className="min-w-0 truncate text-[17px] font-bold tracking-tight">{m.name}</span>
                <RoleBadge
                  label={roleBadgeLabel({
                    isOwner: Boolean(data.company?.ownerEmail && m.email.toLowerCase() === data.company.ownerEmail),
                    memberRole: m.memberRole,
                    industry: data.company?.industry,
                  })}
                />
                {m.openTasks.length > 0 && (
                  <span className="ml-auto shrink-0 rounded-full bg-fill px-3 py-1 text-[13px] font-semibold text-soft">
                    {m.openTasks.length} offen
                  </span>
                )}
              </div>
              <p className="mt-1.5 truncate text-[15px] text-soft">{state.text}</p>
              {late && <p className="mt-0.5 truncate text-[15px] font-medium text-warn">{late}</p>}
            </article>
          );
        })}
      </div>

      {/* Modulare Kacheln (Heute-Dashboard): je Rolle eigene Inhalte */}
      <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          onClick={onGoTeam}
          className="animate-rise rounded-card px-5 py-4 text-left ring-1 ring-line transition hover:ring-ink/40"
        >
          <p className="text-[26px] font-bold leading-[1.1] tabular-nums tracking-tight">{openApprovals}</p>
          <p className="mt-1 text-[13px] leading-[1.45] text-soft">Zeiten zur Freigabe</p>
        </button>
        <div className="animate-rise rounded-card px-5 py-4 ring-1 ring-line" style={{ animationDelay: "70ms" }}>
          {lastInspection ? (
            <>
              <p className="truncate text-[17px] font-bold leading-[1.25] tracking-tight">{lastInspection.site}</p>
              <p className="mt-1 text-[13px] leading-[1.45] text-soft">
                Kontrolle ·{" "}
                {new Date(lastInspection.at).toLocaleDateString("de-DE", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                })}{" "}
                · {lastInspection.byName}
              </p>
            </>
          ) : (
            <>
              <p className="text-[17px] font-bold leading-[1.25] tracking-tight">Kontrollen</p>
              <p className="mt-1 text-[13px] leading-[1.45] text-soft">Noch keine Kontrolle.</p>
            </>
          )}
        </div>
      </div>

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
            {(data.plansToday || []).map((p) => (
              <li key={p.planId} className="rounded-card px-5 py-4 ring-1 ring-line">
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

      {/* Offene Aufgaben des Teams */}
      {openList.length > 0 && (
        <>
          <h4 className="mt-10 text-section font-bold tracking-tight">Offene Aufgaben</h4>
          <ul className="mt-3 flex flex-col gap-3">
            {openList.map(({ member, task }) => (
              <li key={task.id} className="rounded-card px-5 py-4 ring-1 ring-line">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold tracking-tight">{task.title}</span>
                  <span className="shrink-0 text-[13px] tabular-nums text-faint">
                    {task.done}/{task.total} Bereiche
                  </span>
                </div>
                <p className="mt-1 text-sm text-soft">
                  {member.name} · {task.date === today ? "Heute" : dateLabel(task.date)}
                  {task.dueTime ? ` · bis ${task.dueTime} Uhr` : ""}
                </p>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-fill">
                  <div
                    className="h-full rounded-full bg-ink transition-all"
                    style={{ width: `${task.total ? (task.done / task.total) * 100 : 0}%` }}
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
