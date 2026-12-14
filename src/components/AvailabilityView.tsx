"use client";

import { useCallback, useEffect, useState } from "react";
import type { AvailabilityException, AvailabilityV2, AvailabilityWindow } from "@/lib/types";
import { DateInput, TimeInput } from "./TimeField";

const DAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

type DayState = { off: boolean; windows: AvailabilityWindow[] };

/**
 * Verfügbarkeit v2 (Integrationsplan Phase 1): Wochenraster mit
 * MEHREREN Fenstern je Tag, „lieber nicht"-Wünschen und Datums-
 * Ausnahmen. Die Auto-Einteilung plant nur in deine Fenster —
 * Ausnahmen schlagen die Wochenregel.
 */
export default function AvailabilityView() {
  const [days, setDays] = useState<DayState[]>(DAYS.map(() => ({ off: false, windows: [] })));
  const [undesired, setUndesired] = useState<number[]>([]);
  const [exceptions, setExceptions] = useState<AvailabilityException[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");
  const [exDate, setExDate] = useState("");
  const [exKind, setExKind] = useState<"off" | "window">("off");
  const [exFrom, setExFrom] = useState("09:00");
  const [exTo, setExTo] = useState("13:00");
  const [exNote, setExNote] = useState("");
  const [pensum, setPensum] = useState("");
  const [monthOffset, setMonthOffset] = useState(0);
  const [openDay, setOpenDay] = useState<number | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/availability", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = await res.json();
    const v2: AvailabilityV2 | null = data.availability;
    setDays(
      DAYS.map((_, day) => {
        const slot = v2?.weekly?.[day];
        if (slot === "off") return { off: true, windows: [] };
        if (Array.isArray(slot)) return { off: false, windows: slot };
        // Altbestand: einzelnes Fenster-Objekt.
        if (slot && typeof slot === "object") return { off: false, windows: [slot as AvailabilityWindow] };
        return { off: false, windows: [] };
      }),
    );
    setUndesired(v2?.undesiredWeekdays || []);
    setPensum(v2?.monthlyTarget ? String(v2.monthlyTarget) : "");
    setExceptions(data.exceptions || []);
    setLoaded(true);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    setBusy(true);
    setHint("");
    const weekly: AvailabilityV2["weekly"] = {};
    days.forEach((d, i) => {
      if (d.off) weekly[i] = "off";
      else if (d.windows.length) weekly[i] = d.windows;
    });
    const res = await fetch("/api/availability", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        weekly,
        undesiredWeekdays: undesired,
        monthlyTarget: pensum.trim() === "" ? 0 : Number(pensum),
      }),
    }).catch(() => null);
    setBusy(false);
    setHint(res?.ok ? "Gespeichert — so plant die Einteilung mit dir." : "Speichern ging nicht.");
  }

  async function addException() {
    if (!exDate) return;
    setBusy(true);
    const res = await fetch("/api/availability", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: exDate,
        kind: exKind,
        windows: exKind === "window" ? [{ from: exFrom, to: exTo }] : undefined,
        note: exNote || undefined,
      }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      setExNote("");
      void load();
    } else {
      setHint("Ausnahme ging nicht — bitte Fenster prüfen.");
    }
  }

  async function removeException(id: string) {
    await fetch(`/api/availability?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => null);
    void load();
  }

  /** Tag antippen (Stefan, 20:28 Uhr): verfügbar ↔ nicht verfügbar —
      läuft über die Datums-Ausnahmen, die Wochenregel bleibt Basis. */
  async function toggleDay(dateStr: string) {
    const ex = exceptions.find((e) => e.date === dateStr);
    if (ex?.kind === "off") {
      await removeException(ex.id);
      return;
    }
    if (ex) return; // Fenster-Ausnahme bleibt dem Formular unten überlassen.
    setBusy(true);
    await fetch("/api/availability", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: dateStr, kind: "off" }),
    }).catch(() => null);
    setBusy(false);
    void load();
  }

  if (!loaded) return null;

  const patchDay = (day: number, fn: (x: DayState) => DayState) =>
    setDays((prev) => prev.map((x, i) => (i === day ? fn(x) : x)));
  const summary = (d: DayState, day: number) =>
    d.off ? "Nicht verfügbar" : d.windows.length ? d.windows.map((w) => `${w.from}–${w.to}`).join(", ") : undesired.includes(day) ? "Lieber nicht" : "Frei";
  const pensumN = pensum.trim() === "" ? 0 : Number(pensum);

  return (
    <div className="av">
      <h2 className="pcs-h">
        Verfügbarkeit. <span className="pcs-h2">Wann du kannst.</span>
      </h2>

      <section className="av-card av-pensum" aria-label="Pensum">
        <div className="min-w-0 flex-1">
          <p className="av-t">Mein Pensum</p>
          <p className="av-s">Einsätze pro Monat</p>
        </div>
        <div className="av-step">
          <button type="button" aria-label="Weniger" onClick={() => setPensum(String(Math.max(0, pensumN - 1)))}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M5 12h14" /></svg>
          </button>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={31}
            value={pensum}
            onChange={(e) => setPensum(e.target.value)}
            placeholder="0"
            aria-label="Einsätze pro Monat"
          />
          <button type="button" aria-label="Mehr" onClick={() => setPensum(String(Math.min(31, pensumN + 1)))}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </div>
      </section>

      <section className="av-card av-week" aria-label="Woche">
        {DAYS.map((label, day) => {
          const d = days[day];
          const open = openDay === day;
          return (
            <div key={label} className={`av-day ${open ? "is-open" : ""}`}>
              <button type="button" className="av-day-h" aria-expanded={open} onClick={() => setOpenDay(open ? null : day)}>
                <span className="av-dn">{label}</span>
                <span className={`av-ds ${d.off ? "is-off" : d.windows.length ? "is-on" : ""}`}>{summary(d, day)}</span>
                <svg className="av-chev" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden><path d="M4 5.5 7 8.5 10 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
              {open && (
                <div className="av-day-b">
                  <div className="av-chips">
                    <button type="button" aria-pressed={d.off} className={`av-chip ${d.off ? "is-on" : ""}`} onClick={() => patchDay(day, (x) => ({ ...x, off: !x.off }))}>
                      Nicht verfügbar
                    </button>
                    <button
                      type="button"
                      aria-pressed={undesired.includes(day)}
                      className={`av-chip ${undesired.includes(day) ? "is-on" : ""}`}
                      onClick={() => setUndesired((prev) => (prev.includes(day) ? prev.filter((x) => x !== day) : [...prev, day]))}
                    >
                      Lieber nicht
                    </button>
                  </div>
                  {!d.off && (
                    <>
                      {d.windows.map((w, wi) => (
                        <div key={wi} className="av-win">
                          <TimeInput
                            value={w.from}
                            onChange={(e) => patchDay(day, (x) => ({ ...x, windows: x.windows.map((y, j) => (j === wi ? { ...y, from: e.target.value } : y)) }))}
                            className="av-time"
                            aria-label={`${label} von`}
                          />
                          <span className="av-bis">bis</span>
                          <TimeInput
                            value={w.to}
                            onChange={(e) => patchDay(day, (x) => ({ ...x, windows: x.windows.map((y, j) => (j === wi ? { ...y, to: e.target.value } : y)) }))}
                            className="av-time"
                            aria-label={`${label} bis`}
                          />
                          <button type="button" className="av-rm" aria-label="Fenster entfernen" onClick={() => patchDay(day, (x) => ({ ...x, windows: x.windows.filter((_, j) => j !== wi) }))}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                          </button>
                        </div>
                      ))}
                      <button type="button" className="av-add" onClick={() => patchDay(day, (x) => ({ ...x, windows: [...x.windows, { from: "08:00", to: "16:00" }] }))}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
                        Zeitfenster
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </section>

      <button type="button" onClick={() => void save()} disabled={busy} className="pcs-save">
        {busy ? "Speichert …" : "Verfügbarkeit speichern"}
      </button>
      {hint && <p className="pcs-note">{hint}</p>}

      {/* Tage antippen — Kalender des Monats (Stefan, 20:28 Uhr) */}
      {(() => {
        const now = new Date();
        const base = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
        const year = base.getFullYear();
        const month = base.getMonth();
        const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7; // Mo = 0
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const todayStr = now.toLocaleDateString("sv-SE");
        const cells: (string | null)[] = [
          ...Array.from({ length: firstWeekday }, () => null),
          ...Array.from({ length: daysInMonth }, (_, i) => {
            const d = new Date(year, month, i + 1);
            return d.toLocaleDateString("sv-SE");
          }),
        ];
        return (
          <div className="av-card">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-section font-bold tracking-tight">
                {base.toLocaleDateString("de-DE", { month: "long", year: "numeric" })}
              </h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMonthOffset((v) => Math.max(0, v - 1))}
                  disabled={monthOffset === 0}
                  aria-label="Voriger Monat"
                  className="grid h-10 w-10 place-items-center rounded-full bg-fill text-ink transition hover:bg-line active:scale-95 disabled:opacity-40"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
                </button>
                <button
                  type="button"
                  onClick={() => setMonthOffset((v) => Math.min(2, v + 1))}
                  disabled={monthOffset === 2}
                  aria-label="Nächster Monat"
                  className="grid h-10 w-10 place-items-center rounded-full bg-fill text-ink transition hover:bg-line active:scale-95 disabled:opacity-40"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
                </button>
              </div>
            </div>
            <p className="mt-1.5 text-[14px] font-medium text-soft">
              Tippe Tage an, an denen du nicht kannst — sie werden für die Einteilung gesperrt.
              Nochmal tippen macht den Tag wieder frei.
            </p>
            <div className="mt-4 grid grid-cols-7 gap-1.5">
              {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => (
                <span key={d} className="py-1 text-center text-[14px] font-bold text-soft">
                  {d}
                </span>
              ))}
              {cells.map((dateStr, i) => {
                if (!dateStr) return <span key={`leer-${i}`} />;
                const ex = exceptions.find((e) => e.date === dateStr);
                const blocked = ex?.kind === "off";
                const custom = ex?.kind === "window";
                const past = dateStr < todayStr;
                return (
                  <button
                    key={dateStr}
                    type="button"
                    disabled={past || busy}
                    onClick={() => void toggleDay(dateStr)}
                    className={`rounded-xl py-2.5 text-[14px] font-bold tabular-nums transition ${
                      blocked
                        ? "bg-danger/15 text-danger ring-1 ring-danger/40"
                        : custom
                          ? "bg-primary-faint text-primary ring-1 ring-primary/30"
                          : "bg-fill text-ink hover:bg-line"
                    } ${past ? "opacity-35" : ""} ${dateStr === todayStr ? "ring-2 ring-ink/50" : ""}`}
                    title={blocked ? "Nicht verfügbar — antippen zum Freigeben" : custom ? "Andere Zeit (Ausnahme unten)" : "Antippen: an dem Tag nicht verfügbar"}
                  >
                    {Number(dateStr.slice(8))}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}


      <section className="av-card" aria-label="Ausnahmen">
        <p className="av-t">Ausnahmen</p>
        {exceptions.length === 0 ? (
          <p className="av-s mt-1">Keine. Deine Wochenregel gilt an jedem Tag.</p>
        ) : (
          <ul className="av-ex">
            {exceptions.map((e) => (
              <li key={e.id}>
                <span className="min-w-0 flex-1">
                  <b>
                    {new Date(`${e.date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" })}
                    {" · "}
                    {e.kind === "off" ? "Nicht verfügbar" : e.windows?.map((w) => `${w.from}–${w.to} Uhr`).join(", ")}
                  </b>
                  {e.note && <em>{e.note}</em>}
                </span>
                <button type="button" className="av-rm" aria-label="Löschen" onClick={() => void removeException(e.id)}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
              </li>
            ))}
          </ul>
        )}
        <details className="pcs-adv">
          <summary>Ausnahme hinzufügen</summary>
          <div className="av-form">
            <DateInput value={exDate} onChange={(e) => setExDate(e.target.value)} className="av-time av-wide" />
            <div className="av-chips">
              <button type="button" className={`av-chip ${exKind === "off" ? "is-on" : ""}`} onClick={() => setExKind("off")}>Nicht verfügbar</button>
              <button type="button" className={`av-chip ${exKind === "window" ? "is-on" : ""}`} onClick={() => setExKind("window")}>Andere Zeit</button>
            </div>
            {exKind === "window" && (
              <div className="av-win">
                <TimeInput value={exFrom} onChange={(e) => setExFrom(e.target.value)} className="av-time" aria-label="Von" />
                <span className="av-bis">bis</span>
                <TimeInput value={exTo} onChange={(e) => setExTo(e.target.value)} className="av-time" aria-label="Bis" />
              </div>
            )}
            <input value={exNote} onChange={(e) => setExNote(e.target.value)} placeholder="Notiz (optional)" className="av-time av-wide" />
            <button type="button" onClick={() => void addException()} disabled={busy || !exDate} className="pcs-save">
              Hinzufügen
            </button>
          </div>
        </details>
      </section>
    </div>
  );
}
