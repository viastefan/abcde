"use client";

import { useEffect, useMemo, useState } from "react";
import { formatDuration, netMs, type Shift } from "@/lib/types";

type Geo = { lat: number; lng: number; accuracy?: number };

function getGeo(): Promise<Geo | undefined> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(undefined);
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        }),
      () => resolve(undefined),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 },
    );
  });
}

function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

function dayLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" });
}

export default function Clock({
  shifts,
  onChanged,
}: {
  shifts: Shift[];
  onChanged: () => Promise<void> | void;
}) {
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");
  const [, setTick] = useState(0);
  const [editId, setEditId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editNote, setEditNote] = useState("");

  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);

  const active = useMemo(
    () => shifts.find((s) => s.status === "running" || s.status === "paused"),
    [shifts],
  );
  const done = useMemo(() => shifts.filter((s) => s.status === "done"), [shifts]);

  const todayMs = useMemo(() => {
    const today = new Date().toDateString();
    return shifts
      .filter((s) => new Date(s.startAt).toDateString() === today)
      .reduce((sum, s) => sum + netMs(s), 0);
  }, [shifts]);

  async function act(kind: "start" | "pause" | "resume" | "stop") {
    setBusy(true);
    setHint("");
    const geo = await getGeo();
    if (!geo) setHint("Standort wurde nicht freigegeben — Zeit ist trotzdem erfasst.");
    try {
      if (kind === "start") {
        const res = await fetch("/api/shifts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ geo, label }),
        });
        if (!res.ok) throw new Error();
        setLabel("");
      } else if (active) {
        const res = await fetch("/api/shifts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: active.id, action: kind, geo }),
        });
        if (!res.ok) throw new Error();
      }
      await onChanged();
    } catch {
      setHint("Das hat gerade nicht geklappt. Bitte noch einmal versuchen.");
    }
    setBusy(false);
  }

  function startEdit(s: Shift) {
    setEditId(s.id);
    setEditLabel(s.label || "");
    setEditNote(s.note || "");
  }

  async function saveEdit() {
    if (!editId) return;
    setBusy(true);
    await fetch("/api/shifts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: editId, action: "edit", label: editLabel, note: editNote }),
    }).catch(() => undefined);
    setEditId(null);
    await onChanged();
    setBusy(false);
  }

  async function deleteShift(id: string) {
    setBusy(true);
    await fetch("/api/shifts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "delete" }),
    }).catch(() => undefined);
    if (editId === id) setEditId(null);
    await onChanged();
    setBusy(false);
  }

  const inputCls =
    "w-full rounded-2xl bg-white px-4 py-3 text-base outline-none ring-1 ring-neutral-200 placeholder:text-neutral-400 focus:ring-2 focus:ring-neutral-900/70";

  return (
    <>
      {/* Stempeluhr */}
      <section className="rounded-[28px] bg-neutral-50 px-6 py-8 text-center">
        {active ? (
          <>
            <p className="text-sm font-medium uppercase tracking-wide text-neutral-400">
              {active.status === "paused" ? "Pause läuft" : "Schicht läuft"}
              {active.label ? ` · ${active.label}` : ""}
            </p>
            <p className="mt-3 text-6xl font-bold tabular-nums tracking-tight">
              {formatDuration(netMs(active))}
            </p>
            <p className="mt-2 text-sm text-neutral-500">
              Seit {clockTime(active.startAt)} Uhr
              {active.startGeo ? ` · Standort erfasst (± ${active.startGeo.accuracy ?? "?"} m)` : " · ohne Standort"}
            </p>
            <div className="mt-8 flex items-center justify-center gap-3">
              {active.status === "running" ? (
                <button
                  onClick={() => act("pause")}
                  disabled={busy}
                  className="rounded-full bg-white px-7 py-3.5 text-base font-semibold text-neutral-900 shadow-sm ring-1 ring-neutral-200 transition hover:bg-neutral-100 disabled:opacity-50"
                >
                  Pause
                </button>
              ) : (
                <button
                  onClick={() => act("resume")}
                  disabled={busy}
                  className="rounded-full bg-white px-7 py-3.5 text-base font-semibold text-neutral-900 shadow-sm ring-1 ring-neutral-200 transition hover:bg-neutral-100 disabled:opacity-50"
                >
                  Weiter
                </button>
              )}
              <button
                onClick={() => act("stop")}
                disabled={busy}
                className="rounded-full bg-neutral-900 px-7 py-3.5 text-base font-semibold text-white transition hover:bg-neutral-700 disabled:opacity-50"
              >
                Stopp
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm font-medium uppercase tracking-wide text-neutral-400">Bereit</p>
            <p className="mt-3 text-6xl font-bold tabular-nums tracking-tight">{formatDuration(todayMs)}</p>
            <p className="mt-2 text-sm text-neutral-500">heute gearbeitet</p>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Ort oder Kunde (optional)"
              className="mx-auto mt-8 block w-full max-w-xs rounded-2xl bg-white px-4 py-3 text-center text-base outline-none ring-1 ring-neutral-200 placeholder:text-neutral-400 focus:ring-2 focus:ring-neutral-900/70"
            />
            <button
              onClick={() => act("start")}
              disabled={busy}
              className="mt-4 rounded-full bg-[var(--color-accent)] px-10 py-4 text-lg font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              {busy ? "Einen Moment …" : "Start"}
            </button>
          </>
        )}
        {hint && <p className="mt-4 text-[13px] text-neutral-400">{hint}</p>}
      </section>

      {/* Übersicht */}
      <section className="mt-10 pb-4">
        <h2 className="text-lg font-semibold tracking-tight">Deine Schichten</h2>
        {done.length === 0 ? (
          <p className="mt-3 text-sm text-neutral-400">
            Noch keine abgeschlossene Schicht. Deine erste startet oben mit einem Tipp.
          </p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {done.slice(0, 14).map((s) => (
              <li key={s.id} className="rounded-3xl bg-neutral-50 px-5 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold tracking-tight">{formatDuration(netMs(s))}</span>
                  <span className="text-[13px] text-neutral-400">{dayLabel(s.startAt)}</span>
                </div>
                <p className="mt-1 text-sm text-neutral-500">
                  {clockTime(s.startAt)}–{s.endAt ? clockTime(s.endAt) : "…"} Uhr
                  {s.label ? ` · ${s.label}` : ""}
                  {s.breaks.length > 0
                    ? ` · ${s.breaks.length} Pause${s.breaks.length > 1 ? "n" : ""} (${formatDuration(
                        s.breaks.reduce(
                          (sum, b) => sum + (new Date(b.endAt || b.startAt).getTime() - new Date(b.startAt).getTime()),
                          0,
                        ),
                      )})`
                    : ""}
                  {s.startGeo ? " · Standort ✓" : ""}
                </p>
                {s.note && <p className="mt-1 text-sm text-neutral-500">{s.note}</p>}

                {editId === s.id ? (
                  <div className="mt-3 flex flex-col gap-2">
                    <input value={editLabel} onChange={(e) => setEditLabel(e.target.value)} placeholder="Ort oder Kunde" className={inputCls} />
                    <input value={editNote} onChange={(e) => setEditNote(e.target.value)} placeholder="Notiz" className={inputCls} />
                    <div className="flex gap-2">
                      <button
                        onClick={saveEdit}
                        disabled={busy}
                        className="rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700 disabled:opacity-50"
                      >
                        Speichern
                      </button>
                      <button
                        onClick={() => setEditId(null)}
                        className="rounded-full bg-white px-5 py-2.5 text-sm font-medium ring-1 ring-neutral-200 transition hover:bg-neutral-100"
                      >
                        Abbrechen
                      </button>
                      <button
                        onClick={() => deleteShift(s.id)}
                        disabled={busy}
                        className="ml-auto rounded-full px-4 py-2.5 text-sm font-medium text-red-600 transition hover:bg-red-50"
                      >
                        Löschen
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => startEdit(s)}
                    className="mt-2 text-[13px] font-medium text-neutral-400 transition hover:text-neutral-900"
                  >
                    Bearbeiten
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
