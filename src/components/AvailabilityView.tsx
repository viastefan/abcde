"use client";

import { useCallback, useEffect, useState } from "react";
import type { AvailabilityException, AvailabilityV2, AvailabilityWindow } from "@/lib/types";
import { EmptyState } from "./UiStates";

const inputCls =
  "rounded-xl bg-white px-3 py-2 text-[15px] outline-none ring-1 ring-line focus:ring-2 focus:ring-ink/70";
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
      body: JSON.stringify({ weekly, undesiredWeekdays: undesired }),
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

  if (!loaded) return null;

  return (
    <div className="mt-14">
      <h2 className="text-section font-bold tracking-tight">Meine Verfügbarkeit</h2>
      <p className="mt-1.5 max-w-md text-[15px] leading-[1.5] text-soft">
        Wann kannst du arbeiten? Die Einteilung plant nur in deine Fenster — Ausnahmen für
        einzelne Tage weiter unten.
      </p>

      <div className="mt-5 flex flex-col gap-2.5">
        {DAYS.map((label, day) => {
          const d = days[day];
          return (
            <div key={label} className="rounded-card bg-white p-4 ring-1 ring-line">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="w-28 shrink-0 text-[15.5px] font-bold tracking-tight">{label}</span>
                <button
                  type="button"
                  onClick={() =>
                    setDays((prev) => prev.map((x, i) => (i === day ? { ...x, off: !x.off } : x)))
                  }
                  className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${
                    d.off ? "bg-ink text-white" : "bg-fill text-soft hover:text-ink"
                  }`}
                  aria-pressed={d.off}
                >
                  Nicht verfügbar
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setUndesired((prev) =>
                      prev.includes(day) ? prev.filter((x) => x !== day) : [...prev, day],
                    )
                  }
                  className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${
                    undesired.includes(day) ? "bg-secondary-soft text-secondary" : "bg-fill text-soft hover:text-ink"
                  }`}
                  aria-pressed={undesired.includes(day)}
                  title="Weicher Wunsch: Die Einteilung meidet den Tag, wenn es geht."
                >
                  Lieber nicht
                </button>
              </div>
              {!d.off && (
                <div className="mt-3 flex flex-col gap-2">
                  {d.windows.map((w, wi) => (
                    <div key={wi} className="flex flex-wrap items-center gap-2">
                      <input
                        type="time"
                        value={w.from}
                        onChange={(e) =>
                          setDays((prev) =>
                            prev.map((x, i) =>
                              i === day
                                ? { ...x, windows: x.windows.map((y, j) => (j === wi ? { ...y, from: e.target.value } : y)) }
                                : x,
                            ),
                          )
                        }
                        className={inputCls}
                        aria-label={`${label} von`}
                      />
                      <span className="text-soft">bis</span>
                      <input
                        type="time"
                        value={w.to}
                        onChange={(e) =>
                          setDays((prev) =>
                            prev.map((x, i) =>
                              i === day
                                ? { ...x, windows: x.windows.map((y, j) => (j === wi ? { ...y, to: e.target.value } : y)) }
                                : x,
                            ),
                          )
                        }
                        className={inputCls}
                        aria-label={`${label} bis`}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDays((prev) =>
                            prev.map((x, i) =>
                              i === day ? { ...x, windows: x.windows.filter((_, j) => j !== wi) } : x,
                            ),
                          )
                        }
                        className="text-[13.5px] font-semibold text-danger"
                      >
                        Entfernen
                      </button>
                    </div>
                  ))}
                  {d.windows.length === 0 && (
                    <p className="text-[13.5px] font-medium text-soft">
                      Kein Fenster — an dem Tag wirst du nicht automatisch eingeteilt.
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setDays((prev) =>
                        prev.map((x, i) =>
                          i === day ? { ...x, windows: [...x.windows, { from: "08:00", to: "16:00" }] } : x,
                        ),
                      )
                    }
                    className="self-start text-[13.5px] font-semibold text-primary"
                  >
                    + Zeitfenster hinzufügen
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => void save()}
        disabled={busy}
        className="mt-5 rounded-full bg-primary px-7 py-3 text-[15px] font-semibold text-white transition hover:bg-primary/85 disabled:opacity-50"
      >
        {busy ? "Speichert …" : "Verfügbarkeit speichern"}
      </button>
      {hint && <p className="mt-2.5 text-sm font-medium text-soft">{hint}</p>}

      <h3 className="mt-10 text-section font-bold tracking-tight">Ausnahmen</h3>
      <p className="mt-1 text-[14.5px] text-soft">
        Ein einzelner Tag anders als sonst — z. B. ein freier Tag oder andere Zeiten.
      </p>
      {exceptions.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="Keine Ausnahmen." sub="Deine Wochenregel gilt an jedem Tag." compact />
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-2">
          {exceptions.map((e) => (
            <li key={e.id} className="flex items-center gap-3 rounded-card bg-white px-4 py-3 ring-1 ring-line">
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-bold tracking-tight">
                  {new Date(`${e.date}T12:00:00`).toLocaleDateString("de-DE", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  })}
                  {" · "}
                  {e.kind === "off"
                    ? "Nicht verfügbar"
                    : e.windows?.map((w) => `${w.from}–${w.to} Uhr`).join(", ")}
                </span>
                {e.note && (
                  <span className="mt-0.5 block truncate text-[13px] font-medium text-soft">{e.note}</span>
                )}
              </span>
              <button
                type="button"
                onClick={() => void removeException(e.id)}
                className="shrink-0 text-[13.5px] font-semibold text-danger"
              >
                Löschen
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap items-end gap-2 rounded-card bg-white p-4 ring-1 ring-line">
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-soft">
          Datum
          <input type="date" value={exDate} onChange={(e) => setExDate(e.target.value)} className={inputCls} />
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-soft">
          Art
          <select value={exKind} onChange={(e) => setExKind(e.target.value as "off" | "window")} className={inputCls}>
            <option value="off">Nicht verfügbar</option>
            <option value="window">Andere Zeit</option>
          </select>
        </label>
        {exKind === "window" && (
          <>
            <input type="time" value={exFrom} onChange={(e) => setExFrom(e.target.value)} className={inputCls} aria-label="Von" />
            <input type="time" value={exTo} onChange={(e) => setExTo(e.target.value)} className={inputCls} aria-label="Bis" />
          </>
        )}
        <input
          value={exNote}
          onChange={(e) => setExNote(e.target.value)}
          placeholder="Notiz (optional)"
          className={`${inputCls} min-w-[140px] flex-1`}
        />
        <button
          type="button"
          onClick={() => void addException()}
          disabled={busy || !exDate}
          className="rounded-full bg-ink px-5 py-2.5 text-[14px] font-semibold text-white transition hover:bg-ink/75 disabled:opacity-50"
        >
          Ausnahme hinzufügen
        </button>
      </div>
    </div>
  );
}
