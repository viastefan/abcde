"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { enqueueStamp, flushQueue, loadQueue, type QueuedStamp } from "@/lib/offlinequeue";
import { CONDITION_LABELS, driveMsTotal, formatDuration, netMs, type ConditionLevel, type Shift } from "@/lib/types";

const CONDITIONS: ConditionLevel[] = ["leicht", "normal", "stark"];
import { StoryCapture, StoryTimeline } from "./SessionStory";
import { EmptyState } from "./UiStates";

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

/** „02:23:42“ — große Timer-Anzeige. */
function timerText(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function breakMs(shift: Shift, now = Date.now()): number {
  return shift.breaks.reduce((sum, b) => {
    const end = b.endAt ? new Date(b.endAt).getTime() : now;
    return sum + (end - new Date(b.startAt).getTime());
  }, 0);
}

/** „HH:MM“ aus einem ISO-Zeitpunkt — für die Von/Bis-Felder der nachträglichen Fahrzeit. */
function timeInputValue(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Unterschrifts-Feld: Auf dem Handy/Tablet mit Finger oder Stift zeichnen (Canvas). */
export function SignaturePad({ onSave, busy }: { onSave: (dataUrl: string) => void; busy: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const hasInkRef = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.lineWidth = 2.2 * dpr;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#111111";
    }
  }, []);

  function point(e: React.PointerEvent): { x: number; y: number } {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  }

  function startDraw(e: React.PointerEvent) {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const p = point(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  }
  function moveDraw(e: React.PointerEvent) {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const p = point(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    if (!hasInkRef.current) {
      hasInkRef.current = true;
      setHasInk(true);
    }
  }
  function endDraw() {
    drawingRef.current = false;
  }
  function clear() {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    hasInkRef.current = false;
    setHasInk(false);
  }
  function save() {
    const canvas = canvasRef.current;
    if (!canvas || !hasInkRef.current) return;
    onSave(canvas.toDataURL("image/png"));
  }

  return (
    <div>
      <div className="relative overflow-hidden rounded-2xl bg-white ring-1 ring-line">
        <canvas
          ref={canvasRef}
          className="block h-36 w-full touch-none"
          onPointerDown={startDraw}
          onPointerMove={moveDraw}
          onPointerUp={endDraw}
          onPointerLeave={endDraw}
          aria-label="Unterschriftsfeld — hier unterschreiben"
        />
        {!hasInk && (
          <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-faint">
            Hier unterschreiben
          </span>
        )}
        <span className="pointer-events-none absolute inset-x-4 bottom-3 border-b border-dashed border-line" aria-hidden />
      </div>
      <div className="mt-2.5 flex gap-2">
        <button
          onClick={save}
          disabled={busy || !hasInk}
          className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
        >
          Übernehmen
        </button>
        <button
          onClick={clear}
          disabled={busy || !hasInk}
          className="rounded-full bg-white px-5 py-2.5 text-sm font-medium ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
        >
          Löschen
        </button>
      </div>
    </div>
  );
}

/** Runder Session-Timer auf Weiß: graue Skala, Minuten-Fortschritt in der
    Statusfarbe — Akzent-Blau (läuft), Amber (Pause), Schwarz (bereit). */
function TimerRing({ ms, paused, running }: { ms: number; paused: boolean; running: boolean }) {
  const size = 288;
  const c = size / 2;
  const r = 128;
  const circumference = 2 * Math.PI * r;
  const fraction = (ms / 60000) % 60 / 60; // Minuten-Fortschritt der laufenden Stunde

  const ticks = [];
  for (let i = 0; i < 60; i++) {
    const angle = (i * 6 * Math.PI) / 180;
    const isHour = i % 5 === 0;
    const r1 = isHour ? 100 : 106;
    const r2 = 112;
    ticks.push(
      <line
        key={i}
        x1={c + r1 * Math.sin(angle)}
        y1={c - r1 * Math.cos(angle)}
        x2={c + r2 * Math.sin(angle)}
        y2={c - r2 * Math.cos(angle)}
        stroke={isHour ? "rgba(0,0,0,0.35)" : "rgba(0,0,0,0.16)"}
        strokeWidth={isHour ? 2.4 : 1.2}
        strokeLinecap="round"
      />,
    );
  }
  const numbers = [];
  for (let n = 1; n <= 12; n++) {
    const angle = (n * 30 * Math.PI) / 180;
    const rn = 84;
    numbers.push(
      <text
        key={n}
        x={c + rn * Math.sin(angle)}
        y={c - rn * Math.cos(angle)}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize="14"
        fontWeight="600"
        fill="rgba(0,0,0,0.42)"
      >
        {n}
      </text>,
    );
  }

  return (
    <div className="relative mx-auto" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={c} cy={c} r={r} fill="none" stroke="#e7e7e7" strokeWidth="11" />
        <circle
          cx={c}
          cy={c}
          r={r}
          fill="none"
          stroke={paused ? "#d97706" : running ? "#0a84ff" : "#111111"}
          strokeWidth="11"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - fraction)}
          transform={`rotate(-90 ${c} ${c})`}
        />
        {ticks}
        {numbers}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-[40px] font-bold tabular-nums leading-none tracking-tight">
          {timerText(ms)}
        </span>
        <span
          className={`mt-2 text-[13px] font-semibold uppercase tracking-widest ${paused ? "text-pause" : "text-faint"}`}
        >
          {paused ? "Pause" : "Session"}
        </span>
      </div>
    </div>
  );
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
  const [closeoutFor, setCloseoutFor] = useState<string | null>(null);
  const [closeoutCondition, setCloseoutCondition] = useState<ConditionLevel | null>(null);
  const [closeoutNote, setCloseoutNote] = useState("");
  const [closeoutSaved, setCloseoutSaved] = useState(false);
  const [, setTick] = useState(0);
  const [editId, setEditId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editNote, setEditNote] = useState("");
  const [storyOpenId, setStoryOpenId] = useState<string | null>(null);
  const [reportTo, setReportTo] = useState<Record<string, string>>({});
  const [reportNote, setReportNote] = useState<Record<string, string>>({});
  const [signOpenId, setSignOpenId] = useState<string | null>(null);
  const [empSignOpenId, setEmpSignOpenId] = useState<string | null>(null);
  const [empSignName, setEmpSignName] = useState<Record<string, string>>({});
  const [signName, setSignName] = useState<Record<string, string>>({});
  const [signNote, setSignNote] = useState<Record<string, string>>({});
  const [driveOpenId, setDriveOpenId] = useState<string | null>(null);
  const [driveFrom, setDriveFrom] = useState<Record<string, string>>({});
  const [driveTo, setDriveTo] = useState<Record<string, string>>({});
  const [driveNote, setDriveNote] = useState<Record<string, string>>({});

  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);

  /* ── Offline-Stempel (Phase H): Warteschlange + optimistische Anzeige ── */
  const [queue, setQueue] = useState<QueuedStamp[]>([]);
  const onChangedRef = useRef(onChanged);
  onChangedRef.current = onChanged;

  useEffect(() => {
    setQueue(loadQueue());
    let alive = true;
    const sync = async () => {
      const { flushed } = await flushQueue();
      if (!alive) return;
      setQueue(loadQueue());
      if (flushed > 0) await onChangedRef.current();
    };
    void sync();
    const onOnline = () => void sync();
    window.addEventListener("online", onOnline);
    return () => {
      alive = false;
      window.removeEventListener("online", onOnline);
    };
  }, []);

  /** Server-Schichten + offline erfasste Stempel zu einer Anzeige verschmelzen. */
  const allShifts = useMemo(() => {
    const byId = new Map<string, Shift>();
    for (const s of shifts) byId.set(s.id, { ...s, breaks: (s.breaks || []).map((b) => ({ ...b })) });
    for (const q of queue) {
      if (q.kind === "start") {
        byId.set(`offline-${q.qid}`, {
          id: `offline-${q.qid}`,
          userEmail: "",
          status: "running",
          startAt: q.at,
          startGeo: q.geo ? { ...q.geo, at: q.at } : undefined,
          breaks: [],
          drives: [],
          label: q.label,
          offline: true,
          createdAt: q.at,
        });
        continue;
      }
      const target = byId.get(q.shiftId || `offline-${q.startQid}`);
      if (!target) continue;
      if (q.kind === "pause" && target.status === "running") {
        target.status = "paused";
        target.breaks = [...target.breaks, { id: `q-${q.qid}`, startAt: q.at }];
      } else if (q.kind === "resume" && target.status === "paused") {
        target.status = "running";
        const open = target.breaks.find((b) => !b.endAt);
        if (open) open.endAt = q.at;
      } else if (q.kind === "stop" && target.status !== "done") {
        target.status = "done";
        target.endAt = q.at;
        target.offline = true;
        const open = target.breaks.find((b) => !b.endAt);
        if (open) open.endAt = q.at;
      }
    }
    return [...byId.values()].sort((a, b) => b.startAt.localeCompare(a.startAt));
  }, [shifts, queue]);

  const active = useMemo(
    () => allShifts.find((s) => s.status === "running" || s.status === "paused"),
    [allShifts],
  );
  const done = useMemo(() => allShifts.filter((s) => s.status === "done"), [allShifts]);

  const todayMs = useMemo(() => {
    const today = new Date().toDateString();
    return allShifts
      .filter((s) => new Date(s.startAt).toDateString() === today)
      .reduce((sum, s) => sum + netMs(s), 0);
  }, [allShifts]);

  /** Stempel in die Offline-Schlange legen (Netzfehler) und ehrlich melden. */
  function queueOffline(kind: "start" | "pause" | "resume" | "stop", geo: Geo | undefined) {
    const at = new Date().toISOString();
    if (kind === "start") {
      enqueueStamp({ kind, at, label: label || undefined, geo });
      setLabel("");
    } else if (active) {
      enqueueStamp({
        kind,
        at,
        geo,
        shiftId: active.id.startsWith("offline-") ? undefined : active.id,
        startQid: active.id.startsWith("offline-") ? active.id.slice("offline-".length) : undefined,
      });
    }
    setQueue(loadQueue());
    setHint("Offline — Stempel gespeichert, Sync folgt automatisch.");
  }

  async function act(kind: "start" | "pause" | "resume" | "stop") {
    setBusy(true);
    setHint("");
    const geo = await getGeo();
    if (!geo) setHint("Ohne Standort erfasst.");
    const clientAt = new Date().toISOString();
    let res: Response | null = null;
    let networkFail = false;
    try {
      if (kind === "start") {
        res = await fetch("/api/shifts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ geo, label, clientAt }),
        });
      } else if (active) {
        if (active.id.startsWith("offline-")) {
          // Schicht existiert nur auf dem Gerät — direkt in die Schlange.
          queueOffline(kind, geo);
          setBusy(false);
          return;
        }
        res = await fetch("/api/shifts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: active.id, action: kind, geo, clientAt }),
        });
      }
    } catch {
      networkFail = true;
    }
    if (networkFail) {
      queueOffline(kind, geo);
    } else if (res && !res.ok) {
      setHint("Fehlgeschlagen — bitte erneut versuchen.");
    } else if (res?.ok) {
      if (kind === "start") setLabel("");
      if (kind === "stop" && active) {
        // Abschluss-Karte für genau diese Schicht anbieten.
        setCloseoutFor(active.id);
        setCloseoutCondition(null);
        setCloseoutNote("");
        setCloseoutSaved(false);
      }
      await onChanged();
    }
    setBusy(false);
  }

  async function saveCloseout() {
    if (!closeoutFor || !closeoutCondition) return;
    setBusy(true);
    const res = await fetch("/api/shifts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: closeoutFor,
        action: "closeout",
        closeout: { condition: closeoutCondition, note: closeoutNote.trim() || undefined },
      }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      setCloseoutFor(null);
      setCloseoutSaved(true);
      await onChanged();
    } else {
      setHint("Speichern fehlgeschlagen.");
    }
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

  /** Session-Bericht (PDF aus der Story) an die Gegenseite senden. */
  async function sendReport(s: Shift) {
    const to = (reportTo[s.id] || "").trim();
    if (!to) return;
    setBusy(true);
    setReportNote((prev) => ({ ...prev, [s.id]: "" }));
    const res = await fetch("/api/shifts/report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: s.id, to }),
    }).catch(() => null);
    if (res?.ok) {
      setReportNote((prev) => ({ ...prev, [s.id]: `Bericht an ${to} gesendet.` }));
      await onChanged();
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setReportNote((prev) => ({
        ...prev,
        [s.id]: data.error || "Versand fehlgeschlagen.",
      }));
    }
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

  /** Fahrzeit in der laufenden Schicht starten/stoppen (eigene Kategorie). */
  async function driveAct(kind: "driveStart" | "driveStop") {
    if (!active) return;
    if (active.id.startsWith("offline-")) {
      setHint("Fahrzeit erst nach Sync möglich.");
      return;
    }
    setBusy(true);
    setHint("");
    const res = await fetch("/api/shifts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: active.id, action: kind }),
    }).catch(() => null);
    if (!res?.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Fehlgeschlagen.");
    }
    await onChanged();
    setBusy(false);
  }

  /** Fahrzeit nachträglich zu einer Schicht eintragen (Von/Bis am selben Tag). */
  async function addDriveRetro(s: Shift) {
    const from = driveFrom[s.id];
    const to = driveTo[s.id];
    if (!from || !to) return;
    const day = s.startAt.slice(0, 10);
    setBusy(true);
    setDriveNote((prev) => ({ ...prev, [s.id]: "" }));
    const res = await fetch("/api/shifts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: s.id,
        action: "addDrive",
        startAt: new Date(`${day}T${from}:00`).toISOString(),
        endAt: new Date(`${day}T${to}:00`).toISOString(),
      }),
    }).catch(() => null);
    if (res?.ok) {
      setDriveNote((prev) => ({ ...prev, [s.id]: "Fahrzeit eingetragen." }));
      setDriveOpenId(null);
      await onChanged();
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setDriveNote((prev) => ({ ...prev, [s.id]: data.error || "Fehlgeschlagen." }));
    }
    setBusy(false);
  }

  /** Kundenunterschrift speichern (Canvas-Bild + Klarschrift-Name). */
  async function saveSignature(s: Shift, dataUrl: string) {
    const name = (signName[s.id] || "").trim();
    if (!name) {
      setSignNote((prev) => ({ ...prev, [s.id]: "Bitte Namen eintragen." }));
      return;
    }
    setBusy(true);
    const res = await fetch("/api/shifts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: s.id, action: "sign", name, image: dataUrl }),
    }).catch(() => null);
    if (res?.ok) {
      setSignNote((prev) => ({ ...prev, [s.id]: "Unterschrift gespeichert." }));
      setSignOpenId(null);
      await onChanged();
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setSignNote((prev) => ({ ...prev, [s.id]: data.error || "Speichern fehlgeschlagen." }));
    }
    setBusy(false);
  }

  const inputCls =
    "w-full rounded-2xl bg-white px-4 py-3 text-base outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-ink/70";

  const grossActive = active ? Date.now() - new Date(active.startAt).getTime() : 0;
  const pauseActive = active ? breakMs(active) : 0;
  const openBreak = active?.breaks?.find((b) => !b.endAt);
/** Eigene Unterschrift der Arbeitskraft (Bündel 8, Arbeitsschein). */
  async function saveEmployeeSignature(s: Shift, dataUrl: string) {
    const name = (empSignName[s.id] || "").trim();
    if (!name) {
      setSignNote((prev) => ({ ...prev, [s.id]: "Bitte Namen eintragen." }));
      return;
    }
    setBusy(true);
    const res = await fetch("/api/shifts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: s.id, action: "signEmployee", name, image: dataUrl }),
    }).catch(() => null);
    if (res?.ok) {
      setSignNote((prev) => ({ ...prev, [s.id]: "Unterschrift gespeichert." }));
      setEmpSignOpenId(null);
      await onChanged();
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setSignNote((prev) => ({ ...prev, [s.id]: data.error || "Speichern fehlgeschlagen." }));
    }
    setBusy(false);
  }

  const doneBreaks = (active?.breaks || []).filter((b) => b.endAt);
  const driveActive = active ? driveMsTotal(active) : 0;
  const driveOpen = Boolean(active?.drives?.some((d) => !d.endAt));

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start lg:gap-x-14">
      {/* Session-Timer auf Weiß */}
      <section>
        <p className="flex items-center justify-center gap-2 text-center text-sm font-semibold uppercase tracking-widest text-faint">
          <span
            aria-hidden
            className={`h-2.5 w-2.5 shrink-0 rounded-full ${
              active ? (active.status === "paused" ? "bg-pause" : "animate-pulse bg-accent") : "bg-line"
            }`}
          />
          {active ? (active.status === "paused" ? "Pause läuft" : "Session läuft") : "Bereit"}
          {active?.label ? ` · ${active.label}` : ""}
        </p>
        {queue.length > 0 && (
          <p className="mt-2 text-center text-[13px] font-medium text-warn">
            {queue.length} {queue.length === 1 ? "Stempel wartet" : "Stempel warten"} auf Sync.
          </p>
        )}
        {/* Pausen-Karte: Läuft eine Pause, ist sie ein eigener, unübersehbarer
            Zustand — große laufende Dauer statt nur eines kleinen Toggles. */}
        {active?.status === "paused" && openBreak && (
          <div className="mx-auto mt-6 max-w-md rounded-card bg-pause/10 p-5 text-center ring-1 ring-pause/40">
            <p className="text-[12px] font-bold uppercase tracking-widest text-pause">❚❚ Pause läuft</p>
            <p className="mt-2 text-hero font-bold leading-none tabular-nums tracking-tight text-pause">
              {timerText(Date.now() - new Date(openBreak.startAt).getTime())}
            </p>
            <p className="mt-2 text-sm font-medium text-soft">
              seit {clockTime(openBreak.startAt)} Uhr
            </p>
            <button
              onClick={() => act("resume")}
              disabled={busy}
              className="mt-4 w-full rounded-full bg-ink px-6 py-3 text-base font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
            >
              Pause beenden
            </button>
          </div>
        )}
        <div className="mt-5">
          <TimerRing
            ms={active ? netMs(active) : todayMs}
            paused={active?.status === "paused"}
            running={active?.status === "running"}
          />
        </div>

        {active ? (
          <>
            <div className={`mx-auto mt-6 grid max-w-xs gap-4 text-center ${driveActive > 0 || driveOpen ? "grid-cols-3" : "grid-cols-2"}`}>
              <div>
                <p className="text-[12px] font-medium uppercase tracking-wider text-faint">Pausenzeit</p>
                <p className="mt-1 text-xl font-bold tabular-nums">{timerText(pauseActive)}</p>
              </div>
              {(driveActive > 0 || driveOpen) && (
                <div>
                  <p className={`text-[12px] font-medium uppercase tracking-wider ${driveOpen ? "text-accent" : "text-faint"}`}>Fahrzeit</p>
                  <p className="mt-1 text-xl font-bold tabular-nums">{timerText(driveActive)}</p>
                </div>
              )}
              <div>
                <p className="text-[12px] font-medium uppercase tracking-wider text-faint">Gesamtzeit</p>
                <p className="mt-1 text-xl font-bold tabular-nums">{timerText(grossActive)}</p>
              </div>
            </div>
            <p className="mt-3 text-center text-[13px] text-faint">
              Start {clockTime(active.startAt)} Uhr
              {active.startGeo ? ` · Standort erfasst (± ${active.startGeo.accuracy ?? "?"} m)` : " · ohne Standort"}
            </p>
            {/* Beendete Pausen dieser Session als feste Einträge — sie
                verschwinden nicht, sondern stehen mit Von–Bis + Dauer da. */}
            {doneBreaks.length > 0 && (
              <ul className="mx-auto mt-3 flex max-w-xs flex-col gap-1">
                {doneBreaks.map((b) => (
                  <li
                    key={b.id}
                    className="rounded-full bg-pause/10 px-4 py-1.5 text-center text-[13px] font-semibold text-pause"
                  >
                    ❚❚ Pause {clockTime(b.startAt)}–{b.endAt ? clockTime(b.endAt) : "…"} Uhr ·{" "}
                    {formatDuration(new Date(b.endAt!).getTime() - new Date(b.startAt).getTime())}
                  </li>
                ))}
              </ul>
            )}
            {active.geoFlag && (
              <p className="mx-auto mt-3 max-w-xs rounded-2xl bg-warn/10 px-4 py-2.5 text-center text-[13px] font-medium text-warn">
                Standort-Hinweis: Start {active.geoFlag.distanceM} m von „{active.geoFlag.siteName}“ entfernt
                (Radius {active.geoFlag.radiusM} m) — dein Admin sieht die Markierung.
              </p>
            )}
            <div className="mt-7 flex items-center justify-center gap-5">
              {active.status === "running" ? (
                <button
                  onClick={() => act("pause")}
                  disabled={busy}
                  aria-label="Pause"
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-ink ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
                >
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                    <rect x="6" y="5" width="4" height="14" rx="1.4" />
                    <rect x="14" y="5" width="4" height="14" rx="1.4" />
                  </svg>
                </button>
              ) : (
                <button
                  onClick={() => act("resume")}
                  disabled={busy}
                  aria-label="Weiter"
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-ink text-white shadow-pop transition hover:bg-ink/70 disabled:opacity-50"
                >
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                    <path d="M8 5.5v13l11-6.5z" />
                  </svg>
                </button>
              )}
              <button
                onClick={() => act("stop")}
                disabled={busy}
                aria-label="Stopp"
                className="flex h-16 w-16 items-center justify-center rounded-full bg-ink text-white shadow-pop transition hover:bg-ink/70 disabled:opacity-50"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <rect x="6" y="6" width="12" height="12" rx="2" />
                </svg>
              </button>
              <button
                onClick={() => driveAct(driveOpen ? "driveStop" : "driveStart")}
                disabled={busy || active.status !== "running"}
                aria-label={driveOpen ? "Fahrzeit stoppen" : "Fahrzeit starten"}
                title={active.status !== "running" ? "Fahrzeit geht nur ohne laufende Pause" : driveOpen ? "Fahrzeit läuft — tippen zum Stoppen" : "Fahrzeit starten"}
                className={`flex h-16 w-16 items-center justify-center rounded-full transition disabled:opacity-40 ${
                  driveOpen
                    ? "bg-accent text-white shadow-pop"
                    : "bg-white text-ink ring-1 ring-line hover:bg-fill"
                }`}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M4 16.5 5.6 10a2 2 0 0 1 1.9-1.5h9a2 2 0 0 1 1.9 1.5L20 16.5" />
                  <path d="M3 16.5h18V19a1 1 0 0 1-1 1h-1.5a1 1 0 0 1-1-1v-.5h-11V19a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2.5Z" />
                  <circle cx="7.5" cy="14" r="0.6" fill="currentColor" />
                  <circle cx="16.5" cy="14" r="0.6" fill="currentColor" />
                </svg>
              </button>
            </div>
            <p className="mt-3 text-center text-[13px] text-faint">
              {driveOpen ? "Fahrzeit läuft — sie zählt getrennt von der Arbeitszeit." : "Auto-Knopf: Fahrzeit getrennt erfassen."}
            </p>
          </>
        ) : (
          <>
            <p className="mt-2 text-center text-sm text-faint">heute gearbeitet</p>
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Ort oder Kunde (optional)"
              className="mx-auto mt-6 block w-full max-w-xs rounded-full bg-fill px-5 py-3.5 text-center text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/60"
            />
            <div className="mt-6 flex items-center justify-center gap-4">
              <button
                onClick={() => act("start")}
                disabled={busy}
                aria-label="Start"
                className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-ink text-white shadow-pop transition hover:bg-ink/70 disabled:opacity-50"
              >
                <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M8 5.5v13l11-6.5z" />
                </svg>
              </button>
              <span className="text-lg font-semibold">{busy ? "Einen Moment …" : "Start"}</span>
            </div>
          </>
        )}
        {hint && <p className="mt-4 text-center text-[13px] text-soft">{hint}</p>}
      </section>

      {/* Schicht-Abschluss: direkt nach dem Ausstempeln — Zustand + Kurztext */}
      {closeoutFor && (
        <section className="animate-rise mt-8 rounded-panel bg-white p-5 ring-1 ring-line lg:mt-0">
          <h2 className="text-section font-bold tracking-tight">Wie war es?</h2>
          <div className="mt-4 flex gap-1.5">
            {CONDITIONS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCloseoutCondition(c)}
                className={`flex-1 rounded-full px-2 py-2.5 text-[13px] font-semibold transition ${
                  closeoutCondition === c ? "bg-ink text-white" : "bg-fill text-soft hover:text-ink"
                }`}
              >
                {CONDITION_LABELS[c]}
              </button>
            ))}
          </div>
          <input
            value={closeoutNote}
            onChange={(e) => setCloseoutNote(e.target.value)}
            placeholder="Kurztext (optional)"
            maxLength={300}
            className="mt-3 w-full rounded-2xl bg-paper px-4 py-3 text-[15px] outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-ink/70"
          />
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              disabled={busy || !closeoutCondition}
              onClick={saveCloseout}
              className="flex-1 rounded-full bg-ink py-3 text-[15px] font-bold text-white transition disabled:opacity-50"
            >
              Speichern
            </button>
            <button
              type="button"
              onClick={() => setCloseoutFor(null)}
              className="rounded-full bg-fill px-5 py-3 text-[15px] font-semibold"
            >
              Später
            </button>
          </div>
        </section>
      )}
      {closeoutSaved && (
        <p className="animate-rise mt-6 rounded-panel bg-live/10 px-5 py-4 text-[14px] font-medium leading-[1.5] text-live lg:mt-0">
          Abschluss gespeichert.
        </p>
      )}

      <div>
      {/* Session-Story der laufenden Session */}
      {active && (
        <section className="mt-12 lg:mt-0">
          <h2 className="text-section font-bold tracking-tight">Session-Story</h2>
          <div className="mt-4">
            <StoryCapture shift={active} onChanged={onChanged} />
          </div>
          {active.story && active.story.length > 0 && (
            <div className="mt-7">
              <StoryTimeline moments={active.story} />
            </div>
          )}
        </section>
      )}

      {/* Historie */}
      <section className="mt-12">
        <h2 className="text-section font-bold tracking-tight">Deine Schichten</h2>
        {done.length === 0 ? (
          <EmptyState title="Noch keine Schichten." />
        ) : (
          <ul className="mt-2 flex flex-col">
            {done.slice(0, 14).map((s) => (
              <li key={s.id} className="border-b border-fill py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[17px] font-bold tabular-nums tracking-tight">{formatDuration(netMs(s))}</span>
                  <span className="text-[13px] text-faint">{dayLabel(s.startAt)}</span>
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-soft">
                  <span>
                    {clockTime(s.startAt)}–{s.endAt ? clockTime(s.endAt) : "…"} Uhr
                    {s.label ? ` · ${s.label}` : ""}
                    {s.startGeo ? " · Standort ✓" : ""}
                  </span>
                  {s.breaks.length > 0 && (
                    <span className="rounded-full bg-pause/10 px-2.5 py-0.5 text-[12px] font-semibold text-pause">
                      ❚❚ Pause · {formatDuration(breakMs(s))}
                  {s.employeeSignature && (
                    <span className="rounded-full bg-live/10 px-2.5 py-0.5 text-[12px] font-semibold text-live">
                      Unterschrieben
                    </span>
                  )}
                    </span>
                  )}
                  {driveMsTotal(s) > 0 && (
                    <span className="rounded-full bg-accent/10 px-2.5 py-0.5 text-[12px] font-semibold text-accent">
                      Fahrzeit · {formatDuration(driveMsTotal(s))}
                    </span>
                  )}
                  {s.geoFlag && (
                    <span className="rounded-full bg-warn/10 px-2.5 py-0.5 text-[12px] font-semibold text-warn">
                      Standort: {s.geoFlag.distanceM} m von „{s.geoFlag.siteName}“ (Radius {s.geoFlag.radiusM} m)
                    </span>
                  )}
                  {s.offline && (
                    <span className="rounded-full bg-fill px-2.5 py-0.5 text-[12px] font-semibold text-soft">
                      Offline{s.id.startsWith("offline-") ? " · Sync offen" : ""}
                    </span>
                  )}
                  {s.approval?.status === "freigegeben" && (
                    <span className="rounded-full bg-live/10 px-2.5 py-0.5 text-[12px] font-semibold text-live">
                      Freigegeben
                    </span>
                  )}
                  {s.approval?.status === "zurueck" && (
                    <span className="rounded-full bg-warn/10 px-2.5 py-0.5 text-[12px] font-semibold text-warn">
                      Zurückgeschickt{s.approval.comment ? `: „${s.approval.comment}“` : ""}
                    </span>
                  )}
                  {s.closeout && (
                    <span className="rounded-full bg-fill px-2.5 py-0.5 text-[12px] font-semibold text-soft">
                      Abschluss: {CONDITION_LABELS[s.closeout.condition]}
                      {s.closeout.note ? ` — „${s.closeout.note}“` : ""}
                    </span>
                  )}
                </p>
                {/* Jede Pause als eigene, feste Zeile — Von–Bis + Dauer,
                    getrennt von der Arbeitszeit ausgewiesen. */}
                {s.breaks.length > 0 && (
                  <ul className="mt-2 flex flex-col gap-1">
                    {s.breaks.map((b) => (
                      <li key={b.id} className="text-[13px] font-semibold text-pause">
                        ❚❚ Pause {clockTime(b.startAt)}–{b.endAt ? clockTime(b.endAt) : "…"} Uhr
                        {b.endAt
                          ? ` · ${formatDuration(new Date(b.endAt).getTime() - new Date(b.startAt).getTime())}`
                          : ""}
                      </li>
                    ))}
                  </ul>
                )}
                {s.note && <p className="mt-1 text-sm text-soft">{s.note}</p>}

                {s.story && s.story.length > 0 && (
                  <>
                    <button
                      onClick={() => setStoryOpenId(storyOpenId === s.id ? null : s.id)}
                      className="mt-2 text-[13px] font-semibold text-ink transition hover:opacity-70"
                    >
                      Story · {s.story.length} {s.story.length === 1 ? "Moment" : "Momente"} {storyOpenId === s.id ? "▾" : "▸"}
                    </button>
                    {storyOpenId === s.id && (
                      <div className="mt-4">
                        <StoryTimeline moments={s.story} />
                      </div>
                    )}
                  </>
                )}

                {/* Session-Bericht: PDF ansehen, an die Gegenseite senden, vom Kunden unterschreiben lassen */}
                <div className="mt-4 rounded-2xl bg-fill/60 px-4 py-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={`/api/shifts/report?id=${s.id}`}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-ink/70"
                    >
                      PDF
                    </a>
                    {s.storyReport ? (
                      <span className="text-[13px] text-soft">
                        Gesendet an {s.storyReport.sentTo} ·{" "}
                        {new Date(s.storyReport.sentAt).toLocaleDateString("de-DE", { day: "numeric", month: "short" })}
                      </span>
                    ) : (
                      <span className="text-[13px] text-faint">Noch nicht gesendet</span>
                    )}
                  </div>
                  <div className="mt-3 flex gap-2">
                    <input
                      value={reportTo[s.id] || ""}
                      onChange={(e) => setReportTo((prev) => ({ ...prev, [s.id]: e.target.value }))}
                      placeholder="E-Mail"
                      inputMode="email"
                      className="min-w-0 flex-1 rounded-2xl bg-white px-4 py-2.5 text-sm outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-ink/70"
                      aria-label="Empfänger für den Session-Bericht"
                    />
                    <button
                      onClick={() => sendReport(s)}
                      disabled={busy || !(reportTo[s.id] || "").trim()}
                      className="shrink-0 rounded-full bg-white px-5 py-2.5 text-sm font-semibold ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
                    >
                      Senden
                    </button>
                  </div>
                  {reportNote[s.id] && <p className="mt-2 text-[13px] text-soft">{reportNote[s.id]}</p>}

{/* Eigene Unterschrift (Arbeitsschein, Bündel 8) */}
                  <div className="mt-4 border-t border-line/70 pt-3.5">
                    {s.employeeSignature ? (
                      <div className="flex flex-wrap items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={s.employeeSignature.imageUrl}
                          alt={`Unterschrift von ${s.employeeSignature.name}`}
                          className="h-12 rounded-lg bg-white px-2 py-1 ring-1 ring-line"
                        />
                        <p className="text-[13px] text-soft">
                          Unterschrieben · <span className="font-semibold text-ink">{s.employeeSignature.name}</span> ·{" "}
                          {new Date(s.employeeSignature.signedAt).toLocaleDateString("de-DE", { day: "numeric", month: "short" })}
                        </p>
                        <button
                          onClick={() => setEmpSignOpenId(empSignOpenId === s.id ? null : s.id)}
                          className="text-[13px] font-medium text-faint transition hover:text-ink"
                        >
                          Erneut
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setEmpSignOpenId(empSignOpenId === s.id ? null : s.id)}
                        className="text-[13px] font-semibold text-ink transition hover:opacity-70"
                      >
                        Selbst unterschreiben {empSignOpenId === s.id ? "▾" : "▸"}
                      </button>
                    )}
                    {empSignOpenId === s.id && (
                      <div className="mt-3">
                        <input
                          value={empSignName[s.id] || ""}
                          onChange={(e) => setEmpSignName((prev) => ({ ...prev, [s.id]: e.target.value }))}
                          placeholder="Dein Name"
                          className="mb-2.5 w-full rounded-2xl bg-white px-4 py-2.5 text-sm outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-ink/70"
                          aria-label="Dein Name"
                        />
                        <SignaturePad onSave={(dataUrl) => saveEmployeeSignature(s, dataUrl)} busy={busy} />
                      </div>
                    )}
                  </div>

                  {/* Kundenunterschrift auf dem Bericht */}
                  <div className="mt-3 border-t border-line/70 pt-3.5">
                    {s.signature ? (
                      <div className="flex flex-wrap items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={s.signature.imageUrl}
                          alt={`Unterschrift von ${s.signature.name}`}
                          className="h-12 rounded-lg bg-white px-2 py-1 ring-1 ring-line"
                        />
                        <p className="text-[13px] text-soft">
                          Kunde · <span className="font-semibold text-ink">{s.signature.name}</span> ·{" "}
                          {new Date(s.signature.signedAt).toLocaleDateString("de-DE", { day: "numeric", month: "short" })}
                        </p>
                        <button
                          onClick={() => setSignOpenId(signOpenId === s.id ? null : s.id)}
                          className="text-[13px] font-medium text-faint transition hover:text-ink"
                        >
                          Erneut
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setSignOpenId(signOpenId === s.id ? null : s.id)}
                        className="text-[13px] font-semibold text-ink transition hover:opacity-70"
                      >
                        Kunde unterschreiben {signOpenId === s.id ? "▾" : "▸"}
                      </button>
                    )}
                    {signOpenId === s.id && (
                      <div className="mt-3">
                        <input
                          value={signName[s.id] || ""}
                          onChange={(e) => setSignName((prev) => ({ ...prev, [s.id]: e.target.value }))}
                          placeholder="Name des Unterzeichners"
                          className="mb-2.5 w-full rounded-2xl bg-white px-4 py-2.5 text-sm outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-ink/70"
                          aria-label="Name des Unterzeichners"
                        />
                        <SignaturePad onSave={(dataUrl) => saveSignature(s, dataUrl)} busy={busy} />
                      </div>
                    )}
                    {signNote[s.id] && <p className="mt-2 text-[13px] text-soft">{signNote[s.id]}</p>}
                  </div>

                  {/* Fahrzeit nachträglich eintragen */}
                  <div className="mt-3 border-t border-line/70 pt-3">
                    <button
                      onClick={() => {
                        setDriveOpenId(driveOpenId === s.id ? null : s.id);
                        setDriveFrom((prev) => ({ ...prev, [s.id]: prev[s.id] || timeInputValue(s.startAt) }));
                        setDriveTo((prev) => ({ ...prev, [s.id]: prev[s.id] || (s.endAt ? timeInputValue(s.endAt) : "") }));
                      }}
                      className="text-[13px] font-semibold text-ink transition hover:opacity-70"
                    >
                      Fahrzeit nachtragen {driveOpenId === s.id ? "▾" : "▸"}
                    </button>
                    {driveOpenId === s.id && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <label className="flex items-center gap-1.5 text-[13px] text-soft">
                          Von
                          <input
                            type="time"
                            value={driveFrom[s.id] || ""}
                            onChange={(e) => setDriveFrom((prev) => ({ ...prev, [s.id]: e.target.value }))}
                            className="rounded-xl bg-white px-2.5 py-2 text-sm outline-none ring-1 ring-line focus:ring-2 focus:ring-ink/70"
                          />
                        </label>
                        <label className="flex items-center gap-1.5 text-[13px] text-soft">
                          bis
                          <input
                            type="time"
                            value={driveTo[s.id] || ""}
                            onChange={(e) => setDriveTo((prev) => ({ ...prev, [s.id]: e.target.value }))}
                            className="rounded-xl bg-white px-2.5 py-2 text-sm outline-none ring-1 ring-line focus:ring-2 focus:ring-ink/70"
                          />
                        </label>
                        <button
                          onClick={() => addDriveRetro(s)}
                          disabled={busy || !driveFrom[s.id] || !driveTo[s.id]}
                          className="rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                        >
                          Eintragen
                        </button>
                      </div>
                    )}
                    {driveNote[s.id] && <p className="mt-2 text-[13px] text-soft">{driveNote[s.id]}</p>}
                  </div>
                </div>

                {editId === s.id ? (
                  <div className="mt-3 flex flex-col gap-2">
                    <input value={editLabel} onChange={(e) => setEditLabel(e.target.value)} placeholder="Ort oder Kunde" className={inputCls} />
                    <input value={editNote} onChange={(e) => setEditNote(e.target.value)} placeholder="Notiz" className={inputCls} />
                    <div className="flex gap-2">
                      <button
                        onClick={saveEdit}
                        disabled={busy}
                        className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                      >
                        Speichern
                      </button>
                      <button
                        onClick={() => setEditId(null)}
                        className="rounded-full bg-white px-5 py-2.5 text-sm font-medium ring-1 ring-line transition hover:bg-fill"
                      >
                        Abbrechen
                      </button>
                      <button
                        onClick={() => deleteShift(s.id)}
                        disabled={busy}
                        className="ml-auto rounded-full px-4 py-2.5 text-sm font-medium text-danger transition hover:bg-danger/10"
                      >
                        Löschen
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => startEdit(s)}
                    className="mt-2 text-[13px] font-medium text-faint transition hover:text-ink"
                  >
                    Bearbeiten
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>
    </div>
  );
}
