"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import EmptyState from "./EmptyState";

/**
 * Team-Kalender — die Arbeitgeber-Ansicht im Kalender-Tab:
 * geplante Einsätze und erfasste Schichten aller Mitarbeiter.
 * Aufbau (Feinschliff 11.12.2026): ruhige Datums-Navigation, Woche =
 * Wochenstreifen + Tagesliste (mobil vollständig ohne Quer-Scroll;
 * die Personen×Tage-Tabelle bleibt nur am Desktop), Monat = Raster
 * + Tagesliste. Die Arbeitstage sind eine EINSTELLUNG — sie liegen
 * hinter dem kleinen Bearbeiten-Knopf, nicht mehr als Editor in der
 * Ansicht. Daten: /api/admin/calendar.
 */

type CalEntry = { id: string; date: string; startTime: string; endTime?: string; title: string; label?: string; planId?: string };
type CalShift = { id: string; date: string; startAt: string; endAt?: string; status: string; label?: string };
type CalMember = { name: string; email: string; role: string; entries: CalEntry[]; shifts: CalShift[] };
type CalData = { from: string; to: string; workdays: number[]; members: CalMember[] };
type CalAbsence = { userEmail: string; userName: string; kind: string; from: string; to: string; status: string };
const ABSENCE_KIND_LABEL: Record<string, string> = { urlaub: "Urlaub", krank: "Krank", sonstiges: "Sonstiges" };
type CalInspection = { site: string; byName: string; at: string };

const DAY_LABELS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
/** Dezente Personen-Farben für die Markierungen (Bündel 3). */
const MEMBER_COLORS = ["#2545d3", "#7763b4", "#5b8c4e", "#0f766e", "#b84a72", "#0284c7", "#64748b", "#9333ea"];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}
function dateStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function addDays(d: Date, n: number): Date {
  const out = new Date(d);
  out.setDate(out.getDate() + n);
  return out;
}
function mondayOf(d: Date): Date {
  const out = new Date(d);
  out.setHours(0, 0, 0, 0);
  out.setDate(out.getDate() - ((out.getDay() + 6) % 7));
  return out;
}
function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}
function todayStr(): string {
  return dateStr(new Date());
}

function Chevron({ dir }: { dir: "left" | "right" }) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={dir === "left" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}

export default function TeamCalendarView() {
  const [mode, setMode] = useState<"week" | "month">("week");
  const [anchor, setAnchor] = useState(() => new Date());
  const [selected, setSelected] = useState(todayStr());
  const [data, setData] = useState<CalData | null>(null);
  const [absences, setAbsences] = useState<CalAbsence[]>([]);
  const [inspections, setInspections] = useState<CalInspection[]>([]);
  const [noCompany, setNoCompany] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editWorkdays, setEditWorkdays] = useState(false);

  const memberColor = (email: string) => {
    const idx = (data?.members || []).findIndex((m) => m.email === email);
    return MEMBER_COLORS[Math.max(0, idx) % MEMBER_COLORS.length];
  };
  const absencesOn = (key: string) =>
    absences.filter((a) => a.status !== "abgelehnt" && a.from <= key && key <= a.to);
  const inspectionsOn = (key: string) => inspections.filter((i) => dateStr(new Date(i.at)) === key);

  const range = useMemo(() => {
    if (mode === "week") {
      const mon = mondayOf(anchor);
      return { from: dateStr(mon), to: dateStr(addDays(mon, 6)), days: Array.from({ length: 7 }, (_, i) => addDays(mon, i)) };
    }
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const gridStart = mondayOf(first);
    const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
    return { from: dateStr(days[0]), to: dateStr(days[41]), days };
  }, [mode, anchor]);

  // Auswahl immer im sichtbaren Zeitraum halten (nach Navigation:
  // Heute, wenn in der Spanne, sonst der erste Tag).
  useEffect(() => {
    const keys = range.days.map(dateStr);
    if (!keys.includes(selected)) {
      setSelected(keys.includes(todayStr()) ? todayStr() : keys[0]);
    }
  }, [range, selected]);

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/calendar?from=${range.from}&to=${range.to}`, { cache: "no-store" }).catch(() => null);
    if (res?.status === 400) {
      // Keine Firma (oder Fehler): NIE mehr die ganze Ansicht ausblenden
      // (Defekt 11.12.2026 — Kalender war komplett leer). Leere Daten
      // setzen, damit Raster + Leerzustand rendern.
      setNoCompany(true);
      setData({ from: range.from, to: range.to, workdays: [0, 1, 2, 3, 4], members: [] });
      return;
    }
    if (res?.ok) setData(await res.json());
    else setData((d) => d ?? { from: range.from, to: range.to, workdays: [0, 1, 2, 3, 4], members: [] });
    // Markierungen zusätzlich: Abwesenheiten (Team) + Kontrollen.
    const abs = await fetch("/api/absences", { cache: "no-store" }).catch(() => null);
    if (abs?.ok) setAbsences((await abs.json()).absences || []);
    const insp = await fetch("/api/inspections", { cache: "no-store" }).catch(() => null);
    if (insp?.ok) setInspections((await insp.json()).inspections || []);
  }, [range.from, range.to]);

  useEffect(() => {
    void load();
    const refresh = () => void load();
    window.addEventListener("schifta:assignments-changed", refresh);
    return () => window.removeEventListener("schifta:assignments-changed", refresh);
  }, [load]);

  async function toggleWorkday(day: number) {
    if (!data || busy) return;
    const next = data.workdays.includes(day)
      ? data.workdays.filter((d) => d !== day)
      : [...data.workdays, day].sort((a, b) => a - b);
    setBusy(true);
    const res = await fetch("/api/admin/calendar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workdays: next }),
    }).catch(() => null);
    if (res?.ok) {
      const saved = await res.json();
      setData((d) => (d ? { ...d, workdays: saved.workdays } : d));
      window.dispatchEvent(new Event("schifta:assignments-changed"));
    }
    setBusy(false);
  }

  function move(delta: number) {
    setAnchor((a) => (mode === "week" ? addDays(a, delta * 7) : new Date(a.getFullYear(), a.getMonth() + delta, 1)));
  }

  const periodLabel =
    mode === "week"
      ? `${range.days[0].toLocaleDateString("de-DE", { day: "numeric", month: "short" })} – ${range.days[6].toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" })}`
      : anchor.toLocaleDateString("de-DE", { month: "long", year: "numeric" });
  const inCurrentPeriod =
    mode === "week"
      ? range.from <= todayStr() && todayStr() <= range.to
      : anchor.getFullYear() === new Date().getFullYear() && anchor.getMonth() === new Date().getMonth();

  const byMemberDate = useMemo(() => {
    const map = new Map<string, { entries: CalEntry[]; shifts: CalShift[] }>();
    for (const m of data?.members || []) {
      for (const e of m.entries) {
        const key = `${m.email}|${e.date}`;
        const cell = map.get(key) || { entries: [], shifts: [] };
        cell.entries.push(e);
        map.set(key, cell);
      }
      for (const s of m.shifts) {
        const key = `${m.email}|${s.date}`;
        const cell = map.get(key) || { entries: [], shifts: [] };
        cell.shifts.push(s);
        map.set(key, cell);
      }
    }
    return map;
  }, [data]);

  const dayTotals = useMemo(() => {
    const map = new Map<string, { planned: number; present: number }>();
    for (const m of data?.members || []) {
      for (const e of m.entries) {
        const t = map.get(e.date) || { planned: 0, present: 0 };
        t.planned += 1;
        map.set(e.date, t);
      }
      const seen = new Set<string>();
      for (const s of m.shifts) {
        if (seen.has(s.date)) continue;
        seen.add(s.date);
        const t = map.get(s.date) || { planned: 0, present: 0 };
        t.present += 1;
        map.set(s.date, t);
      }
    }
    return map;
  }, [data]);

  const today = todayStr();
  const workdays = data?.workdays || [0, 1, 2, 3, 4];

  /** Tagesliste: alle Einträge eines Tages (Person, Objekt, Zeit) —
      für Wochen-Streifen und Monats-Raster gemeinsam genutzt. */
  function dayDetail(key: string) {
    if (!data) return null;
    const dayAbsences = absencesOn(key);
    const dayInspections = inspectionsOn(key);
    const hasAny =
      data.members.some((m) => {
        const cell = byMemberDate.get(`${m.email}|${key}`);
        return cell && (cell.entries.length > 0 || cell.shifts.length > 0);
      }) ||
      dayAbsences.length > 0 ||
      dayInspections.length > 0;
    return (
      <div>
        <h4 className="text-[17px] font-bold tracking-tight">
          {new Date(`${key}T12:00:00`).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}
          {key === today && (
            <span className="ml-2 rounded-full bg-primary px-2 py-0.5 align-middle text-[11px] font-bold text-white">Heute</span>
          )}
        </h4>
        {!hasAny ? (
          <EmptyState compact title="Noch frei." sub="Keine Termine an diesem Tag." />
        ) : (
          <ul className="mt-1 flex flex-col">
            {data.members.map((m) => {
              const cell = byMemberDate.get(`${m.email}|${key}`) || { entries: [], shifts: [] };
              if (!cell.entries.length && !cell.shifts.length) return null;
              return (
                <li key={m.email} className="border-b border-divider py-3">
                  <p className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: memberColor(m.email) }} aria-hidden />
                    {m.name}
                  </p>
                  {cell.entries.map((e) => (
                    <p key={e.id} className="mt-0.5 text-sm tabular-nums text-soft">
                      {e.startTime}
                      {e.endTime ? `–${e.endTime}` : ""} Uhr · {e.title}
                      {e.label ? ` · ${e.label}` : ""}
                      {e.planId && (
                        <span className="ml-2 rounded-full bg-secondary-soft px-2 py-0.5 text-[11px] font-bold text-secondary">Putzplan</span>
                      )}
                    </p>
                  ))}
                  {cell.shifts.map((s) => (
                    <p key={s.id} className="mt-0.5 text-sm tabular-nums text-soft">
                      Gestartet: {timeLabel(s.startAt)}–{s.endAt ? timeLabel(s.endAt) : "…"} Uhr
                      {s.status === "paused" ? (
                        <span className="font-semibold text-pause"> (Pause)</span>
                      ) : s.status === "running" ? (
                        <span className="font-semibold text-accent"> (läuft)</span>
                      ) : (
                        ""
                      )}
                      {s.label ? ` · ${s.label}` : ""}
                    </p>
                  ))}
                </li>
              );
            })}
            {dayAbsences.map((a) => (
              <li key={`${a.userEmail}-${a.from}`} className="border-b border-divider py-3">
                <p className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-pause" aria-hidden />
                  {a.userName}
                </p>
                <p className="mt-0.5 text-sm text-soft">
                  Abwesend · {ABSENCE_KIND_LABEL[a.kind] || a.kind} · {a.status === "genehmigt" ? "genehmigt" : a.status}
                </p>
              </li>
            ))}
            {dayInspections.map((i, idx) => (
              <li key={idx} className="border-b border-divider py-3">
                <p className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#0f766e]" aria-hidden />
                  Kontrolle · {i.site}
                </p>
                <p className="mt-0.5 text-sm tabular-nums text-soft">von {i.byName} · {timeLabel(i.at)} Uhr</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <div className="mt-6 rounded-card p-5 ring-1 ring-line">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-section font-bold tracking-tight">Team-Kalender</h3>
        <div className="flex rounded-full bg-fill p-1" role="tablist" aria-label="Ansicht">
          {(["week", "month"] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              className={`rounded-full px-4 py-1.5 text-[13px] font-semibold transition ${
                mode === m ? "bg-primary text-white" : "text-soft hover:text-ink"
              }`}
            >
              {m === "week" ? "Woche" : "Monat"}
            </button>
          ))}
        </div>
      </div>

      {/* Zeitraum-Navigation — ruhig: zwei Chevron-Knöpfe, Zeitraum
          mittig, „Heute" nur, wenn man woanders ist. */}
      <div className="mt-5 flex items-center gap-2">
        <button
          onClick={() => move(-1)}
          aria-label={mode === "week" ? "Vorige Woche" : "Voriger Monat"}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-1 ring-line transition hover:bg-fill"
        >
          <Chevron dir="left" />
        </button>
        <span className="flex-1 text-center text-[15px] font-semibold tracking-tight">{periodLabel}</span>
        {!inCurrentPeriod && (
          <button
            onClick={() => setAnchor(new Date())}
            className="shrink-0 text-sm font-semibold text-primary transition hover:text-ink"
          >
            Heute
          </button>
        )}
        <button
          onClick={() => move(1)}
          aria-label={mode === "week" ? "Nächste Woche" : "Nächster Monat"}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-1 ring-line transition hover:bg-fill"
        >
          <Chevron dir="right" />
        </button>
      </div>

      {/* Arbeitstage = Einstellung: nur ein kleiner Knopf in der
          Ansicht; der Editor klappt dezent darunter auf. */}
      <div className="mt-3">
        <button
          type="button"
          onClick={() => setEditWorkdays((v) => !v)}
          aria-expanded={editWorkdays}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-faint transition hover:text-ink"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
          </svg>
          Arbeitstage bearbeiten
        </button>
        {editWorkdays && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-panel bg-fill px-3 py-2.5">
            {DAY_LABELS.map((label, idx) => {
              const on = workdays.includes(idx);
              return (
                <button
                  key={label}
                  onClick={() => toggleWorkday(idx)}
                  disabled={busy}
                  aria-pressed={on}
                  className={`h-9 w-9 rounded-full text-[13px] font-semibold transition ${
                    on ? "bg-primary text-white" : "bg-white text-faint ring-1 ring-line hover:text-ink"
                  }`}
                >
                  {label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setEditWorkdays(false)}
              className="ml-auto text-[13px] font-semibold text-primary transition hover:text-ink"
            >
              Fertig
            </button>
          </div>
        )}
      </div>

      {noCompany && <p className="mt-4 text-sm text-faint">Noch keine Firma angelegt.</p>}

      {!data ? (
        <p className="mt-6 text-sm text-faint">Einen Moment …</p>
      ) : mode === "week" ? (
        <>
          {/* Mobil: Wochenstreifen (alle 7 Tage sichtbar, kein
              Quer-Scroll) + Tagesliste darunter. */}
          <div className="mt-5 lg:hidden">
            <div className="grid grid-cols-7 gap-1">
              {range.days.map((d) => {
                const key = dateStr(d);
                const isWork = workdays.includes((d.getDay() + 6) % 7);
                const totals = dayTotals.get(key);
                return (
                  <button
                    key={key}
                    onClick={() => setSelected(key)}
                    aria-pressed={key === selected}
                    className={`flex flex-col items-center gap-1 rounded-2xl py-2 transition ${
                      key === selected ? "bg-primary-faint" : "hover:bg-fill/60"
                    } ${isWork ? "" : "text-faint"}`}
                  >
                    <span className="text-[12px] font-semibold">{DAY_LABELS[(d.getDay() + 6) % 7]}</span>
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-full text-[15px] tabular-nums ${
                        key === today ? "bg-primary font-bold text-white" : "font-medium"
                      }`}
                    >
                      {d.getDate()}
                    </span>
                    <span className={`h-1.5 w-1.5 rounded-full ${totals ? "bg-primary" : "bg-transparent"}`} aria-hidden />
                  </button>
                );
              })}
            </div>
            <div className="mt-5 border-t border-divider pt-4">{dayDetail(selected)}</div>
          </div>

          {/* Desktop: Personen × Tage als Tabelle (passt dort voll). */}
          <div className="mt-5 hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[760px] border-separate border-spacing-0">
              <thead>
                <tr>
                  <th className="w-36 pb-3 pr-3 text-left align-bottom text-[13px] font-semibold text-faint">Person</th>
                  {range.days.map((d) => {
                    const key = dateStr(d);
                    const isWork = workdays.includes((d.getDay() + 6) % 7);
                    return (
                      <th
                        key={key}
                        className={`pb-3 text-left align-bottom text-[13px] font-semibold ${isWork ? "" : "text-faint"} ${key === today ? "text-ink" : "text-soft"}`}
                      >
                        {DAY_LABELS[(d.getDay() + 6) % 7]}{" "}
                        <span className={`tabular-nums ${key === today ? "rounded-full bg-primary px-1.5 py-0.5 text-white" : ""}`}>
                          {d.getDate()}
                        </span>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {data.members.map((m) => (
                  <tr key={m.email}>
                    <td className="border-t border-divider py-3 pr-3 align-top">
                      <span className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: memberColor(m.email) }} aria-hidden />
                        {m.name}
                      </span>
                    </td>
                    {range.days.map((d) => {
                      const key = dateStr(d);
                      const isWork = workdays.includes((d.getDay() + 6) % 7);
                      const cell = byMemberDate.get(`${m.email}|${key}`) || { entries: [], shifts: [] };
                      return (
                        <td key={key} className={`border-t border-divider px-1.5 py-3 align-top ${isWork ? "" : "bg-fill/60"}`}>
                          <div className="flex flex-col gap-1.5">
                            {cell.entries.slice(0, 2).map((e) => (
                              <span key={e.id} className="block rounded-lg bg-fill px-2 py-1 text-[12px] font-medium leading-tight">
                                {e.startTime} {e.title}
                              </span>
                            ))}
                            {cell.entries.length > 2 && (
                              <span className="px-1 text-[12px] text-faint">+{cell.entries.length - 2} weitere</span>
                            )}
                            {cell.shifts.map((s) => (
                              <span
                                key={s.id}
                                className={`block px-1 text-[12px] font-semibold leading-tight ${
                                  s.status === "done" ? "text-live" : s.status === "paused" ? "text-pause" : "text-accent"
                                }`}
                              >
                                {s.status === "done"
                                  ? `✓ ${timeLabel(s.startAt)}–${s.endAt ? timeLabel(s.endAt) : "…"}`
                                  : s.status === "paused"
                                    ? `❚❚ seit ${timeLabel(s.startAt)}`
                                    : `● seit ${timeLabel(s.startAt)}`}
                              </span>
                            ))}
                            {!cell.entries.length && !cell.shifts.length && (
                              <span className="px-1 text-[12px] text-faint">—</span>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {data.members.length === 0 && <p className="py-3 text-sm text-faint">Keine Termine.</p>}
          </div>
        </>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-7 text-center text-[12px] font-semibold text-faint">
            {DAY_LABELS.map((d) => (
              <span key={d} className="py-1">{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {range.days.map((d) => {
              const key = dateStr(d);
              const inMonth = d.getMonth() === anchor.getMonth();
              const isWork = workdays.includes((d.getDay() + 6) % 7);
              const totals = dayTotals.get(key);
              const dayMembers = data.members.filter((m) =>
                (byMemberDate.get(`${m.email}|${key}`)?.entries.length || 0) > 0,
              );
              const dayAbsences = absencesOn(key);
              const dayInspections = inspectionsOn(key);
              return (
                <button
                  key={key}
                  onClick={() => setSelected(key)}
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl py-1.5 transition ${
                    key === selected ? "bg-primary-faint" : "hover:bg-fill/60"
                  } ${inMonth ? "" : "opacity-35"} ${isWork ? "" : "text-faint"}`}
                >
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-[14px] tabular-nums ${
                      key === today ? "bg-primary font-bold text-white" : "font-medium"
                    }`}
                  >
                    {d.getDate()}
                  </span>
                  {totals && (
                    <span className="text-[11px] font-medium tabular-nums text-soft">
                      {totals.planned} geplant{totals.present ? ` · ${totals.present} da` : ""}
                    </span>
                  )}
                  {(dayMembers.length > 0 || dayAbsences.length > 0 || dayInspections.length > 0) && (
                    <span className="flex items-center gap-1" aria-hidden>
                      {dayMembers.slice(0, 4).map((m) => (
                        <span key={m.email} className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: memberColor(m.email) }} />
                      ))}
                      {dayAbsences.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-pause" />}
                      {dayInspections.length > 0 && <span className="h-1.5 w-1.5 rounded-full bg-[#0f766e]" />}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] font-medium text-soft">
            <span>Punkte: Einsätze je Person</span>
            <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-pause" /> Abwesenheit</span>
            <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[#0f766e]" /> Kontrolle</span>
          </p>

          {/* Tages-Detail */}
          <div className="mt-6 border-t border-divider pt-5">{dayDetail(selected)}</div>
        </>
      )}
    </div>
  );
}
