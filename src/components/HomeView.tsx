"use client";

import { useEffect, useMemo, useState } from "react";
import { formatDuration, netMs, type FestagDecision, type ScheduleEntry, type Shift, type UserRole } from "@/lib/types";
import { captureSource } from "@/lib/source";
import TasksView from "./TasksView";
import EmployerToday from "./EmployerToday";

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

/** Aufeinanderfolgende Tage mit abgeschlossener Schicht, bis heute/gestern. */
function streakDays(shifts: Shift[]): number {
  const days = new Set(
    shifts.filter((s) => s.status === "done").map((s) => todayStr(new Date(s.startAt))),
  );
  let count = 0;
  const cursor = new Date();
  if (!days.has(todayStr(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (days.has(todayStr(cursor))) {
    count += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

export default function HomeView({
  userName,
  userRole,
  shifts,
  onStartShift,
  onGoClock,
  onGoTeam,
}: {
  userName: string;
  userRole: UserRole;
  shifts: Shift[];
  onStartShift: (label?: string) => Promise<void> | void;
  onGoClock: () => void;
  onGoTeam?: () => void;
}) {
  const [plan, setPlan] = useState<ScheduleEntry[]>([]);
  const [festag, setFestag] = useState<{ mode: "demo" | "live"; decisions: FestagDecision[] } | null>(null);
  const [company, setCompany] = useState<{ name: string } | null | undefined>(undefined);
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
      const res = await fetch("/api/festag/decisions", { cache: "no-store" }).catch(() => null);
      if (res?.ok) setFestag(await res.json());
    })();
    void (async () => {
      const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
      if (res?.ok) setCompany((await res.json()).company || null);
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
  const todaysPlan = useMemo(
    () => plan.filter((e) => e.date === today).sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [plan, today],
  );
  const active = shifts.find((s) => s.status === "running" || s.status === "paused");
  const doneToday = useMemo(
    () =>
      shifts
        .filter((s) => s.status === "done" && todayStr(new Date(s.startAt)) === today)
        .sort((a, b) => a.startAt.localeCompare(b.startAt)),
    [shifts, today],
  );
  const todayMs = useMemo(
    () =>
      shifts
        .filter((s) => todayStr(new Date(s.startAt)) === today)
        .reduce((sum, s) => sum + netMs(s), 0),
    [shifts, today],
  );
  const streak = streakDays(shifts);

  async function startPlanned(entry: ScheduleEntry) {
    setBusy(true);
    await onStartShift(entry.label || entry.title);
    setBusy(false);
  }

  return (
    <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-14">
      <div>
      <h2 className="text-title font-bold leading-[1.1] tracking-tight">
        {greeting()}, {firstName}!
      </h2>

      {/* Arbeitgeber-Start: Für Admins steht das Team an erster Stelle. */}
      {userRole === "lead" && <EmployerToday onGoTeam={onGoTeam} />}

      <p className="mt-8 text-[15px] font-semibold uppercase tracking-widest text-faint">Heute</p>
      <p className="mt-1 text-hero font-bold leading-none tabular-nums tracking-tight">{formatDuration(todayMs)}</p>
      {streak > 1 && (
        <p className="mt-3 inline-block rounded-full bg-fill px-3 py-1 text-[13px] font-semibold text-soft">
          Serie: {streak} Tage
        </p>
      )}

      {/* Sessions heute */}
      <h3 className="mt-10 text-section font-bold tracking-tight">Sessions</h3>
      <div className="mt-2 flex flex-col">
        {active && (
          <div className="flex items-center justify-between gap-3 border-b border-fill py-4">
            <div className="min-w-0">
              <p className="flex items-center gap-2 truncate text-[15px] font-medium text-soft">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    active.status === "paused" ? "bg-pause" : "animate-pulse bg-accent"
                  }`}
                />
                {active.label || "Laufende Schicht"}
              </p>
              <p className="mt-0.5 text-headline font-bold tabular-nums tracking-tight">{formatDuration(netMs(active))}</p>
              <p className="text-[13px] text-faint">
                <span className={active.status === "paused" ? "font-semibold text-pause" : "font-semibold text-accent"}>
                  {active.status === "paused" ? "Pause" : "läuft"}
                </span>{" "}
                · seit {timeLabel(active.startAt)} Uhr
              </p>
            </div>
            <button
              onClick={onGoClock}
              aria-label="Zur Stempeluhr"
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink text-white transition hover:bg-ink/70"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <circle cx="12" cy="13" r="7.5" />
                <path d="M12 9.5V13l2.5 2M9.5 3.5h5" />
              </svg>
            </button>
          </div>
        )}
        {doneToday.map((s) => (
          <div key={s.id} className="flex items-center justify-between gap-3 border-b border-fill py-4">
            <div className="min-w-0">
              <p className="truncate text-[15px] font-medium text-soft">{s.label || "Schicht"}</p>
              <p className="mt-0.5 text-headline font-bold tabular-nums tracking-tight">{formatDuration(netMs(s))}</p>
              <p className="text-[13px] text-faint">
                {timeLabel(s.startAt)}–{s.endAt ? timeLabel(s.endAt) : "…"} Uhr
              </p>
            </div>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-live/10 text-live">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 12.5l5 5L20 6.5" />
              </svg>
            </span>
          </div>
        ))}
        {todaysPlan.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-3 border-b border-fill py-4">
              <div className="min-w-0">
                <p className="truncate text-[15px] font-medium text-soft">
                  {e.title}
                  {e.assignedBy ? " · vom Admin geplant" : ""}
                </p>
                <p className="mt-0.5 text-headline font-bold tabular-nums tracking-tight">
                  {e.startTime}
                  {e.endTime ? `–${e.endTime}` : ""} Uhr
                </p>
                <p className="text-[13px] text-faint">{e.label || "Geplante Schicht"}</p>
              </div>
              <button
                onClick={() => startPlanned(e)}
                disabled={busy}
                aria-label={`Schicht „${e.title}" starten`}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-ink text-white transition hover:bg-ink/70 disabled:opacity-50"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M8 5.5v13l11-6.5z" />
                </svg>
              </button>
            </div>
          ))}
        {!active && !doneToday.length && !todaysPlan.length && (
          <p className="py-4 text-[15px] text-faint">Noch keine Sessions heute.</p>
        )}
      </div>

      {/* Firmen-Beitritt, solange keine Firma zugeordnet ist */}
      {company === null && (
        <section className="mt-10 rounded-card p-5 ring-1 ring-line">
          <h3 className="text-section font-bold tracking-tight">
            {userRole === "lead" ? "Deine Firma" : "Einer Firma beitreten"}
          </h3>
          {userRole === "lead" ? (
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
                  className="min-w-0 flex-1 rounded-2xl bg-fill px-4 py-3 text-base uppercase outline-none placeholder:normal-case placeholder:text-faint focus:ring-2 focus:ring-ink/70"
                  aria-label="Einladungs-Code"
                />
                <button
                  onClick={joinCompany}
                  disabled={joinState === "busy" || !joinCode.trim()}
                  className="shrink-0 rounded-full bg-ink px-5 py-3 text-base font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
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

      </div>

      <div>
      {/* Aufgaben des Tages (nur sichtbar, wenn es welche gibt) */}
      <TasksView />

      {/* Festag-Entscheidungen */}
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
                  className="mt-3 inline-flex rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-ink/70"
                >
                  In Festag entscheiden
                </a>
              </article>
            ))}
          </div>
        </section>
      )}
      </div>
    </div>
  );
}
