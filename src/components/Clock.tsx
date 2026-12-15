"use client";


import { createPortal } from "react-dom";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { enqueueStamp, flushQueue, loadQueue, type QueuedStamp } from "@/lib/offlinequeue";
import { patchShiftWithRetry } from "@/lib/shiftaction";
import { coordsText, osmPointUrl, siteMatchFor } from "@/lib/geo";
import { getActiveSite, getAutoSwitch, setActiveSite as setActiveSiteContext } from "@/lib/site-context";
import { naechsteMotivation } from "@/lib/motivation";
import { naechsterSchlussSatz } from "@/lib/schichtende";
import GoogleMap from "./GoogleMap";
import Avatar from "./Avatar";
import ObjectIcon from "./ObjectIcon";
import ObjectHead from "./ObjectHead";
import ShiftGlyph, { shiftPart, shiftTitle } from "./ShiftGlyph";
import ShiftSheet from "./ShiftSheet";
import LabelPicker from "./LabelPicker";
import InfoChip, { ChipIcon } from "./InfoChip";
import { breakMsTotal, CONDITION_LABELS, driveMsTotal, formatDuration, netMs, type ConditionLevel, type JobSite, type ScheduleEntry, type Shift } from "@/lib/types";
import { serverNow } from "@/lib/servertime";

const CONDITIONS: ConditionLevel[] = ["leicht", "normal", "stark"];
import { StoryCapture, StoryTimeline } from "./SessionStory";
import { useT } from "@/lib/i18n/client";
import { TimeInput } from "./TimeField";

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
      { enableHighAccuracy: true, timeout: 4500, maximumAge: 30000 },
    );
  });
}

/**
 * Standort für eine Aktion holen — aber NIE die Aktion blockieren
 * (Bug-Fix 11.12.2026, Stefan: „Pause beenden geht nicht"): Bisher
 * wartete jeder Tipp bis zu 8 s auf GPS, der Knopf wirkte tot.
 * Jetzt: maximal 2,2 s warten, danach läuft die Aktion ohne Standort
 * weiter (ehrlich als „Ohne Standort erfasst" vermerkt).
 */
async function getGeoFast(): Promise<Geo | undefined> {
  return Promise.race([
    getGeo(),
    new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 2200)),
  ]);
}

/**
 * Standort für den SCHICHTSTART (Stefan, 23:55 Uhr): Beim ersten
 * Start zeigt iOS das Freigabe-Pop-up — der 2,2-s-Abbruch von
 * getGeoFast lief dem Dialog davon, die Schicht startete OHNE
 * Standort und oben wurde keiner angezeigt. Jetzt gilt: Ist die
 * Freigabe schon erteilt → Schnellweg wie bisher. Steht sie noch
 * aus → wird die Entscheidung des Nutzers abgewartet (bis 12 s,
 * kein vorzeitiger Abbruch), die Position kommt mit dem Start an
 * und steht danach oben in der Uhr-Ansicht (Karte + Start-Standort).
 * Verweigert → ehrlich ohne Standort weiter.
 */
export async function getGeoForStart(): Promise<Geo | undefined> {
  if (!("geolocation" in navigator)) return undefined;
  let state: string | undefined;
  try {
    state = (await navigator.permissions?.query({ name: "geolocation" as PermissionName }))?.state;
  } catch {
    state = undefined;
  }
  if (state === "denied") return undefined;
  if (state === "granted") return getGeoFast();
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy),
        }),
      () => resolve(undefined),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  });
}

function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}
/** Tageskopf der Schichtenliste: „Heute", „Gestern" oder „Do., 10. Dez.". */
function dayHead(iso: string): string {
  const d = new Date(iso);
  const t = new Date();
  const y = new Date(t);
  y.setDate(t.getDate() - 1);
  if (d.toDateString() === t.toDateString()) return "Heute";
  if (d.toDateString() === y.toDateString()) return "Gestern";
  return d.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
}

/** „02:23:42“ — große Timer-Anzeige. */
function timerText(ms: number): string {
  // Nie negativ: direkt nach dem Tipp kann die Serverzeit einen Hauch vor
  // der lokalen liegen, sonst stand kurz „-1:-1:-1" da (13.12.2026).
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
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

/** Entfernung lesbar: „170 m" / „1,2 km". */
function distanceText(m: number): string {
  if (m < 1000) return `${m} m`;
  return `${(m / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 })} km`;
}

/** Standort-Zeile eines Starts (Bündel 11): Objekt + Entfernung +
    Bereich — oder ehrlich „ohne Standort". */
function stampLocationText(shift: Shift, sites: JobSite[], geo: Shift["startGeo"]): string {
  if (!geo) return "Ohne Standort";
  const match = siteMatchFor(sites, shift.label, geo);
  if (match) {
    return `${distanceText(match.distanceM)} von „${match.site.name}" · ${match.within ? "im Bereich" : `außerhalb (Radius ${match.site.radiusM} m)`}`;
  }
  return `Standort erfasst (± ${geo.accuracy ?? "?"} m)`;
}

/** Kleiner Karten-Pin (Standort-Markierung in Zeilen). */
function PinIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <path d="M12 21s-7-5.5-7-11a7 7 0 0 1 14 0c0 5.5-7 11-7 11Z" />
      <circle cx="12" cy="10" r="2.6" />
    </svg>
  );
}

function Check() {
  return (
    <span aria-label="erledigt" className="grid h-[17px] w-[17px] shrink-0 place-items-center rounded-full bg-live text-white">
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
  );
}

/** Zeitleiste einer Schicht: Arbeit grün, Pausen violett, Anfang und Ende darunter. */
function ShiftBar({ shift }: { shift: Shift }) {
  const start = new Date(shift.startAt).getTime();
  const end = shift.endAt ? new Date(shift.endAt).getTime() : Date.now();
  const span = Math.max(1, end - start);
  const pauses = (shift.breaks || [])
    .map((b) => {
      const a = Math.max(start, new Date(b.startAt).getTime());
      const z = Math.min(end, b.endAt ? new Date(b.endAt).getTime() : end);
      return z > a ? { left: ((a - start) / span) * 100, width: ((z - a) / span) * 100, id: b.id } : null;
    })
    .filter(Boolean) as { left: number; width: number; id: string }[];
  return (
    <div className="mt-4" aria-hidden>
      <div className="relative h-2.5 overflow-hidden rounded-full bg-live">
        {pauses.map((p) => (
          <span
            key={p.id}
            className="absolute inset-y-0"
            style={{ left: `${p.left}%`, width: `max(4px, ${p.width}%)`, background: "var(--color-pause)" }}
          />
        ))}
      </div>
    </div>
  );
}

export default function Clock({
  shifts,
  onChanged,
  part = "all",
  afterCard,
}: {
  /** Zwischen Schicht-Karte und „Heute“ (Schnellzugriff-Leiste). */
  afterCard?: ReactNode;
  shifts: Shift[];
  onChanged: () => Promise<void> | void;
  /** Zusammenlegung (Stefan, 13.12.2026): „start" = nur der Schicht-
   *  Container mit Heute, Abschluss und Momenten (oben auf „Neu
   *  starten"), „records" = nur die Historie (Stundenzettel). */
  part?: "all" | "start" | "records";
}) {
  const { t: tr } = useT();
  const [label, setLabel] = useState("");
  const [sheetShiftId, setSheetShiftId] = useState<string | null>(null);
  // Admin/Inhaber sieht das Feld mit Adressen + @Kunde immer; Mitglieder
  // wählen ihre Objekte (Chips) und tippen nur, wenn es keine gibt.
  const [isAdminUser, setIsAdminUser] = useState(false);
  useEffect(() => {
    void fetch("/api/places?q=", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => setIsAdminUser(Boolean(j?.admin)))
      .catch(() => {});
  }, []);
  // „Schicht hier starten“ aus der Aufgaben-Detailseite: das Objekt steht
  // dann schon als Ziel oben (Karte + Name), ein Tipp auf Start genügt.
  useEffect(() => {
    try {
      const pending = sessionStorage.getItem("schifta:start-at");
      if (pending) {
        sessionStorage.removeItem("schifta:start-at");
        setLabel(pending);
      }
    } catch {
      /* Ohne Speicher bleibt das Feld leer. */
    }
  }, []);
  const [busy, setBusy] = useState(false);
  // Schwebende Steuerung (Stefan, 14.12.2026): Liegt die Uhr mit Pause/Beenden
  // außerhalb des Bildschirms, steht sie unten als Leiste — Beenden ist immer erreichbar.
  const timerRowRef = useRef<HTMLDivElement | null>(null);
  const [rowVisible, setRowVisible] = useState(true);
  const [dockOn, setDockOn] = useState(false);

  const [hint, setHint] = useState("");
  // Positive Spiel-Rückmeldung zum Schichtende (Gamification).
  const [cheer, setCheer] = useState<string | null>(null);
  const [closeoutFor, setCloseoutFor] = useState<string | null>(null);
  const [closeoutCondition, setCloseoutCondition] = useState<ConditionLevel | null>(null);
  const [closeoutNote, setCloseoutNote] = useState("");
  const [closeoutSaved, setCloseoutSaved] = useState(false);
  const [, setTick] = useState(0);
  const [editId, setEditId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editNote, setEditNote] = useState("");
  const [storyOpenId, setStoryOpenId] = useState<string | null>(null);
  // Schicht-Details gestaffelt (Stefan, 22:13 Uhr): Die Liste zeigt
  // nur Dauer + Tag + Ort; alles Weitere klappt per Tipp auf.
  const [detailOpenId, setDetailOpenId] = useState<string | null>(null);
  const [reportTo, setReportTo] = useState<Record<string, string>>({});
  const [reportNote, setReportNote] = useState<Record<string, string>>({});
  const [signOpenId, setSignOpenId] = useState<string | null>(null);
  const [empSignOpenId, setEmpSignOpenId] = useState<string | null>(null);
  const [empSignName, setEmpSignName] = useState<Record<string, string>>({});
  const [signName, setSignName] = useState<Record<string, string>>({});
  const [signNote, setSignNote] = useState<Record<string, string>>({});
  const [driveOpenId, setDriveOpenId] = useState<string | null>(null);
  const [sendOpenId, setSendOpenId] = useState<string | null>(null);

  /** Genau ein Feld im Schicht-Detail ist offen; erneutes Tippen schließt es. */
  function openPanel(s: Shift, kind: "send" | "self" | "kunde" | "drive") {
    const isOpen =
      (kind === "send" && sendOpenId === s.id) ||
      (kind === "self" && empSignOpenId === s.id) ||
      (kind === "kunde" && signOpenId === s.id) ||
      (kind === "drive" && driveOpenId === s.id);
    setSendOpenId(!isOpen && kind === "send" ? s.id : null);
    setEmpSignOpenId(!isOpen && kind === "self" ? s.id : null);
    setSignOpenId(!isOpen && kind === "kunde" ? s.id : null);
    setDriveOpenId(!isOpen && kind === "drive" ? s.id : null);
    if (!isOpen && kind === "drive") {
      setDriveFrom((prev) => ({ ...prev, [s.id]: prev[s.id] || timeInputValue(s.startAt) }));
      setDriveTo((prev) => ({ ...prev, [s.id]: prev[s.id] || (s.endAt ? timeInputValue(s.endAt) : "") }));
    }
  }

  /** Arbeitsschein als PDF-Datei über das Teilen-Menü des Geräts weitergeben. */
  async function shareReport(s: Shift) {
    const url = `/api/shifts/report?id=${encodeURIComponent(s.id)}`;
    try {
      const res = await fetch(url);
      if (!res.ok || !(res.headers.get("Content-Type") || "").includes("pdf")) throw new Error("load");
      const blob = await res.blob();
      const file = new File([blob], `arbeitsschein-${s.startAt.slice(0, 10)}.pdf`, { type: "application/pdf" });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (nav.share && nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title: "Arbeitsschein" });
        return;
      }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
      setReportNote((prev) => ({ ...prev, [s.id]: "Teilen ging gerade nicht. Über „Arbeitsschein“ öffnen und dort teilen." }));
    }
  }
  const [driveFrom, setDriveFrom] = useState<Record<string, string>>({});
  const [driveTo, setDriveTo] = useState<Record<string, string>>({});
  const [driveNote, setDriveNote] = useState<Record<string, string>>({});

  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    // Hintergrund drosselt den Takt — bei Rückkehr sofort neu rechnen
    // (die Uhren leiten ihren Stand ohnehin aus Zeitstempeln ab).
    const onVis = () => {
      if (document.visibilityState === "visible") setTick((x) => x + 1);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);

  /* Objekte der Firma — Grundlage der Objekt-/Entfernungs-Anzeige an
     den Starten (Bündel 11). Ohne Firma bleibt die Liste leer. */
  const [sites, setSites] = useState<JobSite[]>([]);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
      if (alive && res?.ok) setSites((await res.json()).company?.sites || []);
    })();
    return () => {
      alive = false;
    };
  }, []);

  /* Plan-Einträge (SOLL) für das Logbuch im Schicht-Detail (Stefan,
     12.12.2026, 11:19 Uhr): Der Abgleich Ist/Soll kommt aus dem
     Dienstplan desselben Tages — ohne Plan-Eintrag zeigt das Logbuch
     ehrlich nur die Ist-Werte. */
  const [planEntries, setPlanEntries] = useState<ScheduleEntry[]>([]);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const res = await fetch("/api/schedule", { cache: "no-store" }).catch(() => null);
      if (alive && res?.ok) setPlanEntries(((await res.json()).entries || []) as ScheduleEntry[]);
    })();
    return () => {
      alive = false;
    };
  }, []);

  function sollFor(s: Shift): { von: string; bis?: string; dauerMs: number | null } | null {
    const d = new Date(s.startAt);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const sameDay = planEntries.filter((p) => p.date === key);
    if (sameDay.length === 0) return null;
    const e = sameDay.find((p) => s.label && p.label && p.label === s.label) || sameDay[0];
    const toMin = (t: string) => {
      const [h, m] = t.split(":").map(Number);
      return (h || 0) * 60 + (m || 0);
    };
    return {
      von: e.startTime,
      bis: e.endTime,
      dauerMs: e.endTime ? Math.max(0, (toMin(e.endTime) - toMin(e.startTime)) * 60_000) : null,
    };
  }

  /* ── Offline-Start (Phase H): Warteschlange + optimistische Anzeige ── */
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

  /** Server-Schichten + offline erfasste Start zu einer Anzeige verschmelzen. */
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

  // Automatisch beendete Schicht (Stefan, 14.12.2026, 17:00 Uhr): Endet eine
  // Schicht ohne Tipp auf „Beenden" (Auto-Ende, anderes Gerät), kommt
  // trotzdem das Sicherungs-Pop-up — nie still.
  const prevActiveRef = useRef<{ id: string; label?: string | null } | null>(null);
  const manualStopAt = useRef(0);
  useEffect(() => {
    const prev = prevActiveRef.current;
    if (prev && !active) {
      const ended = allShifts.find((x) => x.id === prev.id && x.status === "done");
      if (ended && Date.now() - manualStopAt.current > 20000) {
        window.dispatchEvent(
          new CustomEvent("schifta:schichtende", {
            detail: { satz: naechsterSchlussSatz(), offline: false, dur: formatDuration(netMs(ended)), where: ended.label || undefined },
          }),
        );
      }
    }
    prevActiveRef.current = active ? { id: active.id, label: active.label } : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active?.id, allShifts]);

  const todayMs = useMemo(() => {
    const today = new Date().toDateString();
    return allShifts
      .filter((s) => new Date(s.startAt).toDateString() === today)
      .reduce((sum, s) => sum + netMs(s), 0);
  }, [allShifts]);

  // Nach dem Schichtende bleibt die Tageszeit eine Stunde lang groß in der
  // Karte stehen, danach steht sie nur noch in der Liste „Heute“ (Stefan,
  // 14.12.2026: kein Timer am Dashboard, wenn gerade keine Schicht ist).
  const lastEndMs = useMemo(() => {
    let m = 0;
    for (const s of allShifts) if (s.status === "done" && s.endAt) m = Math.max(m, new Date(s.endAt).getTime());
    return m;
  }, [allShifts]);
  const [, bumpIdle] = useState(0);
  const [pickOpen, setPickOpen] = useState(false);
  const showRecent = !active && todayMs > 0 && lastEndMs > 0 && Date.now() - lastEndMs < 60 * 60 * 1000;
  useEffect(() => {
    if (!showRecent) return;
    const left = 60 * 60 * 1000 - (Date.now() - lastEndMs);
    const t = window.setTimeout(() => bumpIdle((n) => n + 1), Math.max(1000, left + 500));
    return () => window.clearTimeout(t);
  }, [showRecent, lastEndMs]);

  /** Start in die Offline-Schlange legen (Netzfehler) und ehrlich melden. */
  function queueOffline(kind: "start" | "pause" | "resume" | "stop", geo: Geo | undefined, startLabel?: string) {
    const at = new Date().toISOString();
    if (kind === "start") {
      enqueueStamp({ kind, at, label: (startLabel ?? label) || undefined, geo });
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
    setHint(
      kind === "stop"
        ? "Kein Netz — Schichtende auf dem Gerät gesichert, wird automatisch gesendet."
        : kind === "start"
          ? "Kein Netz — Start auf dem Gerät gesichert, wird automatisch gesendet."
          : "Kein Netz — auf dem Gerät gesichert, wird automatisch gesendet.",
    );
    if (kind === "stop") {
      // Feierabend-Pop-up auch offline (Siegel-Zeile sagt ehrlich:
      // Verankerung folgt beim Sync).
      window.dispatchEvent(
        new CustomEvent("schifta:schichtende", { detail: { satz: naechsterSchlussSatz(), offline: true } }),
      );
    }
  }

  async function act(kind: "start" | "pause" | "resume" | "stop", startLabel?: string) {
    const useLabel = startLabel !== undefined ? startLabel : label;
    setBusy(true);
    setHint("");
    // Bug-Fix (Stefan, 22:12 Uhr: „Schicht beenden geht nicht"): Die
    // Funktion lief OHNE try/finally — schlug der Refetch nach dem
    // Stopp (oder ein Zwischenschritt) fehl, blieb `busy` für immer
    // gesetzt: Button dauerhaft deaktiviert, Schicht sah ewig laufend
    // aus, obwohl der Server längst „done" gespeichert hatte. Jetzt
    // setzt das finally den Zustand in JEDEM Fall zurück, Serverfehler
    // zeigen ihren echten Text, und der Refetch ist einzeln abgesichert.
    try {
      // Start wartet die Standort-Freigabe ab (23:55 Uhr), alle
      // anderen Aktionen bleiben schnell (nie blockieren, 22:12 Uhr).
      const geo = kind === "start" ? await getGeoForStart() : await getGeoFast();
      if (!geo) setHint("Ohne Standort erfasst.");
      // KEINE Geräte-Zeit mitschicken (Timer-Logik, 12.12.2026,
      // 19:26 Uhr): Online-Start/Pause/Stopp bekommen ihren Zeit-
      // stempel vom SERVER — die Geräte-Uhr ist keine Wahrheit mehr.
      // Nur die Offline-Schlange (flushQueue) übergibt ihre erfasste
      // Geräte-Zeit, ausdrücklich als offlineCapture markiert.
      let res: Response | null = null;
      let networkFail = false;
      try {
        if (kind === "start") {
          res = await fetch("/api/shifts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ geo, label: useLabel }),
          });
        } else if (active) {
          if (active.id.startsWith("offline-")) {
            // Schicht existiert nur auf dem Gerät — direkt in die Schlange.
            queueOffline(kind, geo, useLabel);
            return;
          }
          res = await patchShiftWithRetry({ id: active.id, action: kind, geo });
          if (!res) networkFail = true;
        }
      } catch {
        networkFail = true;
      }
      if (networkFail) {
        queueOffline(kind, geo, useLabel);
      } else if (res && !res.ok) {
        const errData = (await res.json().catch(() => null)) as { error?: string } | null;
        setHint(errData?.error || "Fehlgeschlagen — bitte erneut versuchen.");
      } else if (res?.ok) {
      if (kind === "start") {
        setLabel("");
        // Glückskeks-Moment (Stefan, 23:00 Uhr): Statt „Los" ein
        // MOTIVIERENDER SATZ aus dem Pool (200+, ohne direkte
        // Wiederholung), eingeblendet mit den Iris-Punkten —
        // Overlay in der AppShell (SpellOverlay).
        window.dispatchEvent(new CustomEvent("schifta:motivation", { detail: naechsteMotivation() }));
        // Play startet UND führt auf die Seite des Einsatzes (Stefan,
        // 14.12.2026, 12:20 Uhr): Gebäude, Team, Aufgaben, Karte.
        if (useLabel) window.dispatchEvent(new CustomEvent("schifta:shift-started", { detail: { label: useLabel } }));
      }
      if (kind === "stop" && active) {
        manualStopAt.current = Date.now();
        // Feierabend-Pop-up (Stefan, 12.12.2026, 11:17/11:20 Uhr):
        // „Endlich geschafft!" + immer anderer Abschluss-Satz + Iris
        // + Vertrauens-Siegel (ShiftEndOverlay in der AppShell).
        window.dispatchEvent(
          new CustomEvent("schifta:schichtende", {
            detail: { satz: naechsterSchlussSatz(), offline: false, dur: formatDuration(netMs(active)), where: active.label || undefined },
          }),
        );
        // Spiel-Rückmeldung der Schicht (Coins/Level/Pokale) feiern.
        const data = (await res.clone().json().catch(() => null)) as {
          game?: { coinsAwarded: number; levelUp: boolean; level: { name: string }; newTrophies: { title: string }[] };
        } | null;
        if (data?.game && (data.game.coinsAwarded > 0 || data.game.newTrophies.length)) {
          const parts = [`Feierabend — starke Arbeit! +${data.game.coinsAwarded} Punkte`];
          if (data.game.levelUp) parts.push(`Neues Level: ${data.game.level.name}!`);
          for (const t of data.game.newTrophies) parts.push(`Neuer Pokal: ${t.title}`);
          setCheer(parts.join(" · "));
          window.setTimeout(() => setCheer(null), 9000);
        }
        // Abschluss-Karte für genau diese Schicht anbieten.
        setCloseoutFor(active.id);
        setCloseoutCondition(null);
        setCloseoutNote("");
        setCloseoutSaved(false);
      }
        // Refetch einzeln abgesichert: Ein Fehler hier darf weder den
        // Erfolg der Aktion rückgängig machen noch den Button sperren.
        try { await onChanged(); } catch { /* Refetch-Fehler ignorieren */ }
      }
    } finally {
      setBusy(false);
    }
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
      // Vertrauens-Moment (Stefan, 12.12.2026, 11:20 Uhr): Auch der
      // Bericht trägt die Sicherungs-Aussage — versiegelt versendet.
      setReportNote((prev) => ({ ...prev, [s.id]: `Bericht an ${to} gesendet — Inhalt fälschungssicher im Protokoll gesichert.` }));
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
    try {
      const res = await fetch("/api/shifts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: active.id, action: kind }),
      }).catch(() => null);
      if (!res?.ok) {
        const data = res ? await res.json().catch(() => ({})) : {};
        setHint(data.error || "Fehlgeschlagen.");
      }
      try { await onChanged(); } catch { /* Refetch-Fehler ignorieren */ }
    } finally {
      setBusy(false);
    }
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

  const inputCls =
    "w-full rounded-2xl bg-white px-4 py-3 text-base outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-ink/70";

  // Haupt-Uhr auf der SERVER-Uhr (lib/servertime): Start-Zeitstempel
  // setzt der Server — die Geräte-Uhr darf die Dauer nicht verfälschen.
  const nowMs = serverNow();
  const grossActive = active ? nowMs - new Date(active.startAt).getTime() : 0;
  const openBreak = active?.breaks?.find((b) => !b.endAt);
  const driveActive = active ? driveMsTotal(active) : 0;
  const driveOpen = Boolean(active?.drives?.some((d) => !d.endAt));

  /* Objekt-Abgleich der laufenden Schicht (Bündel 11): Name, Adresse,
     Entfernung und Bereich des Start-Starts — auf einen Blick. */
  const activeMatch = active ? siteMatchFor(sites, active.label, active.startGeo) : null;
  const activeSite = activeMatch?.site;
  const activeObjectName = activeSite?.name || active?.label;

  // Live-Position (nur bei Opt-in): für die Karten-Karte oben.
  const [livePos, setLivePos] = useState<{ lat: number; lng: number; at: string } | null>(null);
  const [liveOptIn, setLiveOptIn] = useState(false);
  useEffect(() => {
    if (!active) {
      setLivePos(null);
      return;
    }
    let alive = true;
    const poll = async () => {
      try {
        const r = await fetch("/api/shifts/livepos");
        const d = r.ok ? await r.json() : null;
        if (!alive) return;
        setLiveOptIn(Boolean(d?.optIn));
        setLivePos(d?.position || null);
      } catch {
        /* offline */
      }
    };
    void poll();
    const iv = setInterval(() => void poll(), 20000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Mitwirkende im Objekt (Stefan, 13.12.2026): Der laufende Container
     nennt Schicht, Objekt und wer dort mitwirkt (Admin + Team). Wer gerade
     arbeitet, trägt einen grünen Live-Punkt; das eigene Bild atmet leicht.
     Die Liste kommt aus /api/projects/today — dort prüft der Server je
     Betrachter, wer welches Objekt sehen darf (Standort-Sichtbarkeit). */
  type Crew = { name: string; email: string; avatarUrl?: string; isOwner?: boolean; memberRole?: string; live?: boolean; paused?: boolean };
  const [crewData, setCrewData] = useState<{ projects: { name: string; members: Crew[] }[]; team: Crew[] } | null>(null);
  useEffect(() => {
    if (!active) return;
    let alive = true;
    const load = async () => {
      const r = await fetch("/api/projects/today", { cache: "no-store" }).catch(() => null);
      const d = r?.ok ? await r.json().catch(() => null) : null;
      if (alive && d) setCrewData({ projects: d.projects || [], team: d.team || [] });
    };
    void load();
    const iv = setInterval(() => void load(), 30000);
    return () => {
      alive = false;
      clearInterval(iv);
    };
  }, [active?.id, active?.status]); // eslint-disable-line react-hooks/exhaustive-deps
  const crew: Crew[] = (() => {
    if (!active || !crewData) return [];
    const me = active.userEmail.toLowerCase();
    const liveBy = new Map(crewData.team.map((t) => [t.email.toLowerCase(), t]));
    const key = (activeObjectName || "").trim().toLowerCase();
    const row = crewData.projects.find((p) => p.name.trim().toLowerCase() === key);
    const list: Crew[] = [...(row?.members || [])];
    const owner = crewData.team.find((t) => t.isOwner);
    if (owner && !list.some((m) => m.email.toLowerCase() === owner.email.toLowerCase())) list.unshift(owner);
    const self = liveBy.get(me);
    if (self && !list.some((m) => m.email.toLowerCase() === me)) list.push(self);
    return list
      .map((m) => {
        const t = liveBy.get(m.email.toLowerCase());
        const isMe = m.email.toLowerCase() === me;
        return {
          ...m,
          live: isMe ? true : Boolean(t?.live),
          paused: isMe ? active.status === "paused" : Boolean(t?.paused),
        };
      })
      .sort((a, b) => Number(b.email.toLowerCase() === me) - Number(a.email.toLowerCase() === me) || Number(b.live) - Number(a.live) || Number(b.isOwner) - Number(a.isOwner));
  })();
  const activePlan = active ? sollFor(active) : null;
  const activeEntry = (() => {
    if (!active) return null;
    const d = new Date(active.startAt);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const same = planEntries.filter((p) => p.date === k);
    return same.find((p) => active.label && p.label === active.label) || same[0] || null;
  })();

  /* „Heute"-Verlauf als Schicht-Karten (Stefan, 11.12.2026, Nr. 156):
     Pro Schicht EINE klare Karte — Objekt + Status oben, darin kompakt
     Start → Pause(n) → Stopp mit Standort-Kurzinfo. Keine flache
     Ereignis-Liste mehr, keine abgeschnittenen Texte, keine Linien. */
  type TodayEvent = { key: string; title: string; meta: string };
  const todayCards: { shift: Shift; events: TodayEvent[] }[] = [];
  {
    const today = new Date().toDateString();
    const todays = allShifts
      .filter((s) => new Date(s.startAt).toDateString() === today)
      .sort((a, b) => a.startAt.localeCompare(b.startAt));
    for (const s of todays) {
      // Die laufende Schicht steht oben schon groß (Start, Ort, Zeit);
      // hier nur, wenn sie Pausen hat, die oben nicht stehen.
      if (s.id === active?.id && !(s.breaks || []).length) continue;
      const events: TodayEvent[] = [
        {
          key: `${s.id}-start`,
          title: `Start ${clockTime(s.startAt)} Uhr`,
          meta: stampLocationText(s, sites, s.startGeo),
        },
      ];
      for (const b of s.breaks || []) {
        events.push({
          key: `${s.id}-break-${b.id}`,
          title: `❚❚ Pause ${clockTime(b.startAt)}–${b.endAt ? clockTime(b.endAt) : "…"} Uhr`,
          meta: b.startGeo ? "Standort ✓" : "ohne Standort",
        });
      }
      if (s.status === "done" && s.endAt) {
        events.push({
          key: `${s.id}-stop`,
          title: `Stopp ${clockTime(s.endAt)} Uhr`,
          meta: stampLocationText(s, sites, s.endGeo),
        });
      }
      todayCards.push({ shift: s, events });
    }
  }

  const ownPos = liveOptIn && livePos ? livePos : active?.startGeo;
  // Steht man im Bereich des Objekts, liegen beide Punkte übereinander;
  // dann trägt nur das Objekt den Punkt (live: grüner Puls daran).
  const atSite = Boolean(activeSite && activeMatch?.within && !(liveOptIn && livePos));
  const clockMarkers = [
    ...(ownPos && !atSite
      ? [
          {
            id: "me",
            lat: ownPos.lat,
            lng: ownPos.lng,
            label: "Du",
            sub: liveOptIn && livePos ? "Live-Standort" : "Start-Standort",
            live: Boolean(liveOptIn && livePos),
            href: osmPointUrl(ownPos.lat, ownPos.lng),
          },
        ]
      : []),
    ...(activeSite
      ? [
          {
            id: "site",
            lat: activeSite.lat,
            lng: activeSite.lng,
            label: activeSite.name,
            sub: activeSite.address || "Objekt",
            color: atSite ? "#c2581f" : "#1a1916",
            href: osmPointUrl(activeSite.lat, activeSite.lng),
          },
        ]
      : []),
  ];

  /* Vor dem Start: Zeigt das Eingabe-Label auf ein bekanntes Objekt,
     steht dessen Karte schon oben (Orientierung vor dem Start). */
  const preSite =
    !active && label.trim()
      ? sites.find((s) => s.name.toLowerCase() === label.trim().toLowerCase()) || null
      : null;
  const mapMarkers =
    clockMarkers.length > 0
      ? clockMarkers
      : preSite
        ? [
            {
              id: "site",
              lat: preSite.lat,
              lng: preSite.lng,
              label: preSite.name,
              sub: preSite.address || "Objekt",
              color: "#1a1916",
              href: osmPointUrl(preSite.lat, preSite.lng),
            },
          ]
        : [];

  /* Auto-Switch (Stefan, 20:27 Uhr): Läuft eine Schicht in einem
     anderen Projekt als dem angezeigten, wechselt die Kopfzeile
     automatisch dorthin — wenn der Schalter an ist. Manuelles
     Wechseln bleibt jederzeit möglich und gilt bis zum nächsten
     Einsatz in einem anderen Projekt. */
  const activeId = active?.id;
  useEffect(() => {
    if (!activeId || !activeObjectName) return;
    if (!getAutoSwitch()) return;
    if (getActiveSite() !== activeObjectName) setActiveSiteContext(activeObjectName);
  }, [activeId, activeObjectName]);

  const hasActive = Boolean(active);
  useEffect(() => {
    setDockOn(true);
  }, []);
  useEffect(() => {
    const el = timerRowRef.current;
    if (!el || !hasActive || typeof IntersectionObserver === "undefined") {
      setRowVisible(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => setRowVisible(e.isIntersecting && e.intersectionRatio > 0.9), { threshold: [0, 0.9, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, [hasActive, part]);
  const dock =
    dockOn && active && !rowVisible && part !== "records"
      ? createPortal(
          <div className="shift-dock" role="group" aria-label={tr("shift.endShift")}>
            <span className={`shift-dock-dot ${active.status === "paused" ? "is-paused" : ""}`} aria-hidden />
            {active.status === "paused" && <span className="shift-dock-lbl">Pause</span>}
            <span className="shift-dock-time tabular-nums">
              {active.status === "paused" && openBreak
                ? timerText(serverNow() - new Date(openBreak.startAt).getTime())
                : timerText(Math.max(0, grossActive - breakMsTotal(active, nowMs)))}
            </span>
            <button
              onClick={() => act(active.status === "paused" ? "resume" : "pause")}
              disabled={busy}
              aria-label={active.status === "paused" ? tr("shift.continue") : tr("shift.pause")}
              className={`shift-pill shift-ico ${active.status === "paused" ? "is-resume" : "is-pause"}`}
            >
              {active.status === "paused" ? (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2z" /></svg>
              ) : (
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden><rect x="6" y="5" width="4.2" height="14" rx="1.4" /><rect x="13.8" y="5" width="4.2" height="14" rx="1.4" /></svg>
              )}
            </button>
            <button onClick={() => act("stop")} disabled={busy} aria-label={busy ? tr("shift.ending") : tr("shift.end")} className="shift-pill shift-ico is-stop">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><rect x="5.5" y="5.5" width="13" height="13" rx="3.2" /></svg>
            </button>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className="w-full">
      {dock}
      {part !== "records" && (<>
      {/* Status-Karte (Bündel 11): Status, Objekt, Standort, Arbeitszeit —
          alles auf einen Blick, ohne Dekor und ohne Erklärtext. */}
      <section>
        {queue.length > 0 && (
          <p className="mb-3 text-[14px] font-medium text-warn">
            {queue.length} {queue.length === 1 ? "Start wartet" : "Starts warten"} auf Sync.
          </p>
        )}
        {/* Standort-Container (Stefan, 20:33 Uhr): Die Karten-Karte
            gehört IMMER oben in die Schicht-Ansicht — auch ohne
            erfassten Standort (dann ehrlicher Platzhalter statt
            Verschwinden). Google-Karte mit Key, sonst die eingebaute
            helle Fallback-Karte (GoogleMap fällt selbst zurück). */}
        {/* Schicht-Container (Stefan, 13.12.2026: „Start rund, kombiniert
            mit dem Schicht-Container, Liquid Glass wie das neueste iOS"):
            EIN Glas-Container — oben die echte Karte, darunter Objekt und
            Zeit, unten die runden Tasten (Start, Pause, Beenden). Pause
            ist ein Zustand derselben Karte, keine zweite Karte mehr. */}
        <div
          className={`shift-glass relative overflow-hidden rounded-[34px] ${
            active ? (active.status === "paused" ? "is-paused" : "is-running") : "is-idle"
          }`}
        >
          {(active || preSite) && (
            <div className="relative overflow-hidden rounded-[26px] m-2 mb-0">
              {mapMarkers.length > 0 ? (
                <GoogleMap markers={mapMarkers} height={190} plain />
              ) : (
                <div className="map-ground grid h-[190px] place-items-center px-6 text-center">
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" className="text-faint" aria-label={tr("shift.noLocation")}>
                    <path d="M12 21.7S5.3 15.9 5.3 10.6a6.7 6.7 0 1 1 13.4 0c0 5.3-6.7 11.1-6.7 11.1Zm0-9a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.6Z" />
                  </svg>
                </div>
              )}
              {(() => {
                const point = active ? ownPos : preSite;
                const text = active
                  ? liveOptIn && livePos
                    ? `${tr("shift.liveLocation")}${activeObjectName ? `, ${activeObjectName}` : ""}`
                    : !active.startGeo
                      ? ""
                      : activeMatch
                        ? activeMatch.within
                          ? tr("shift.atSite", { d: distanceText(activeMatch.distanceM) })
                          : tr("shift.awayFromSite", { d: distanceText(activeMatch.distanceM) })
                        : tr("shift.locationCaptured", { m: active.startGeo.accuracy ?? "?" })
                  : preSite
                    ? preSite.name
                    : "";
                if (!text) return null;
                const dot =
                  active && liveOptIn && livePos
                    ? "animate-pulse bg-live"
                    : active && activeMatch && !activeMatch.within
                      ? "bg-warn"
                      : active
                        ? "bg-live"
                        : "bg-primary";
                const inner = (
                  <>
                    <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
                    <span className="truncate">{text}</span>
                  </>
                );
                const cls =
                  "map-pill absolute bottom-3 left-3 z-10 flex max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-full px-3.5 py-2 text-[14px] font-semibold";
                return point ? (
                  <a href={osmPointUrl(point.lat, point.lng)} target="_blank" rel="noreferrer" className={cls} aria-label={`${text}, ${tr("shift.openInMaps")}`}>
                    {inner}
                  </a>
                ) : (
                  <p className={cls}>{inner}</p>
                );
              })()}
            </div>
          )}

          <div className="px-6 pb-6 pt-5">
            {active ? (
              <>
                {/* Farbige Chips statt Punkt + grauer Zeile (Stefan,
                    13.12.2026): der grüne Live-Punkt sitzt schon an der
                    Standort-Pille oben — hier stehen Beginn bzw. Pause
                    als getönte Chips mit Icon, daneben echte Pausen. */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {active.status === "paused" ? (
                    <InfoChip tone="pause" icon={ChipIcon.pause}>
                      {tr("shift.breakSince", { time: clockTime(openBreak?.startAt ?? active.startAt) })}
                    </InfoChip>
                  ) : (
                    <InfoChip tone="live" icon={ChipIcon.play}>
                      {tr("shift.since", { time: clockTime(active.startAt) })}
                    </InfoChip>
                  )}
                  {active.status === "paused" ? (
                    <InfoChip tone="neutral" icon={ChipIcon.clock}>
                      {tr("shift.startedAt", { time: clockTime(active.startAt) })}
                    </InfoChip>
                  ) : (
                    breakMsTotal(active, nowMs) > 0 && (
                      <InfoChip tone="pause" icon={ChipIcon.coffee}>
                        {tr("shift.breaks")} {formatDuration(breakMsTotal(active, nowMs))}
                      </InfoChip>
                    )
                  )}
                </div>
                {activeObjectName && (
                  <p className="mt-2 text-[26px] font-bold leading-[1.1] tracking-[-0.025em]">{activeObjectName}</p>
                )}
                <p className="mt-1 text-[15px] font-semibold text-soft">
                  {activePlan
                    ? `${activeEntry?.title && activeEntry.title !== activeObjectName ? `${activeEntry.title}, ` : `${tr("shift.shift")} `}${tr("shift.clock", { time: `${activePlan.von}${activePlan.bis ? `–${activePlan.bis}` : ""}` })}`
                    : tr("shift.noPlan")}
                </p>
                {crew.length > 0 && (
                  <div className="mt-4 flex items-center gap-3">
                    <div className="flex shrink-0 items-center">
                      {crew.slice(0, 5).map((m, i) => {
                        const isMe = m.email.toLowerCase() === active.userEmail.toLowerCase();
                        return (
                          <span
                            key={m.email}
                            className={`crew-face relative block rounded-full ${i ? "-ml-2.5" : ""} ${
                              m.live && !m.paused ? "is-live" : m.live ? "is-paused" : ""
                            } ${isMe && active.status !== "paused" ? "is-me" : ""}`}
                            style={{ zIndex: 10 - i }}
                            title={`${isMe ? tr("home.you") : m.name}${m.isOwner ? " (Admin)" : ""}${m.live ? (m.paused ? `, ${tr("shift.pause")}` : `, ${tr("shift.workingNow")}`) : ""}`}
                          >
                            <Avatar name={m.name} email={m.email} avatarUrl={m.avatarUrl} size={36} />
                            {m.live && <span aria-hidden className="crew-dot" />}
                          </span>
                        );
                      })}
                    </div>
                    {(() => {
                      const meMail = active.userEmail.toLowerCase();
                      const others = crew.filter((m) => m.email.toLowerCase() !== meMail);
                      const liveOthers = others.filter((m) => m.live && !m.paused).length;
                      const names = others.slice(0, 3).map((m) => `${m.name.split(" ")[0]}${m.isOwner ? " (Admin)" : ""}`);
                      const more = others.length > 3 ? ` ${tr("shift.andMore", { n: others.length - 3 })}` : "";
                      return (
                        <div className="min-w-0 leading-tight">
                          {others.length > 0 && (
                            <p className="text-[15px] font-semibold text-ink">{tr("shift.with", { names: `${names.join(", ")}${more}` })}</p>
                          )}
                          <p className="crew-live-text mt-0.5 text-[14px] font-semibold">
                            {active.status === "paused"
                              ? tr("shift.youOnBreak")
                              : liveOthers === 1
                                ? tr("shift.youAndOne", { name: others.find((m) => m.live && !m.paused)?.name.split(" ")[0] || "" })
                                : liveOthers > 1
                                  ? tr("shift.youAndN", { n: liveOthers })
                                  : tr("shift.youWorking")}
                          </p>
                        </div>
                      );
                    })()}
                  </div>
                )}
                {/* Zeit und Tasten (Stefan, 13.12.2026, 19:30 Uhr): Die Uhr
                    links, rechts daneben klar beschriftet „Pause" bzw.
                    „Weiter" und „Beenden" — am Handy darunter. */}
                <div className="shift-timerow" ref={timerRowRef}>
                  <p className={`font-display text-[60px] font-extrabold leading-none tabular-nums tracking-[-0.05em] ${active.status === "paused" ? "shift-paused-t" : ""}`}>
                    {active.status === "paused" && openBreak
                      ? timerText(serverNow() - new Date(openBreak.startAt).getTime())
                      : timerText(Math.max(0, grossActive - breakMsTotal(active, nowMs)))}
                  </p>
                  <div className="shift-ctrl">
                    <button
                      onClick={() => act(active.status === "paused" ? "resume" : "pause")}
                      disabled={busy}
                      className={`shift-pill ${active.status === "paused" ? "is-resume" : "is-pause"}`}
                    >
                      {active.status === "paused" ? (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M7.5 4.8v14.4L19.5 12z" /></svg>
                      ) : (
                        <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                          <rect x="5.5" y="4.5" width="4.6" height="15" rx="1.6" />
                          <rect x="13.9" y="4.5" width="4.6" height="15" rx="1.6" />
                        </svg>
                      )}
                      {active.status === "paused" ? tr("shift.continue") : tr("shift.pause")}
                    </button>
                    <button onClick={() => act("stop")} disabled={busy} className="shift-pill is-stop">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden><rect x="5" y="5" width="14" height="14" rx="3.2" /></svg>
                      {busy ? tr("shift.ending") : tr("shift.end")}
                    </button>
                  </div>
                </div>
                {active.status === "paused" && (
                  <p className="mt-3 text-[15px] font-semibold text-soft">
                    Arbeitspause läuft. Gearbeitet hast du bisher {formatDuration(Math.max(0, grossActive - breakMsTotal(active, nowMs)))}.
                  </p>
                )}
              </>
            ) : (
              <div className="flex items-center gap-4">
                <div className="min-w-0 flex-1">
                  {preSite ? (
                    <>
                      <p className="text-[24px] font-bold leading-[1.12] tracking-[-0.025em]">{preSite.name}</p>
                      {preSite.address && <p className="mt-1 truncate text-[15px] font-medium text-soft">{preSite.address}</p>}
                    </>
                  ) : showRecent ? (
                    <>
                      <p className="font-display text-[40px] font-extrabold leading-none tabular-nums tracking-[-0.04em]">{timerText(todayMs)}</p>
                      <p className="mt-1.5 text-[15px] font-medium text-soft">{tr("shift.workedToday")}</p>
                    </>
                  ) : (
                    <>
                      <span className="shift-ready-chip">
                        <i aria-hidden />
                        {tr("shift.readyChip")}
                      </span>
                      <p className="mt-3 text-[28px] font-extrabold leading-[1.08] tracking-[-0.03em]">{tr("shift.ready")}</p>
                    </>
                  )}
                  {(sites.length === 0 || isAdminUser) && <LabelPicker value={label} onChange={setLabel} sites={sites} onOpenChange={setPickOpen} />}
                </div>
                <button
                  onClick={() => act("start")}
                  disabled={busy}
                  aria-label={tr("plus.shift")}
                  className={`shift-start ${pickOpen ? "is-tucked" : ""}`}
                >
                  {busy ? (
                    <span className="shift-start-spin" aria-hidden />
                  ) : (
                    <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M8.5 5.2v13.6L19.5 12z" /></svg>
                  )}
                </button>
              </div>
            )}
            {!active && sites.length > 0 && (
              <div className="-mx-6 mt-5 flex gap-2 overflow-x-auto px-6 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label={tr("shift.pickSite")}>
                {sites.map((s) => {
                  const sel = label.trim().toLowerCase() === s.name.toLowerCase();
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setLabel(sel ? "" : s.name)}
                      aria-pressed={sel}
                      className={`shrink-0 rounded-full px-4 py-2.5 text-[14.5px] font-semibold transition active:scale-[0.97] ${
                        sel ? "shift-chip is-on" : "shift-chip"
                      }`}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
              )}
          </div>
        </div>
        {cheer && (
          <p className="mt-3 rounded-2xl bg-primary-faint px-4 py-3 text-[14px] font-semibold text-primary">
            {cheer}
          </p>
        )}
        {hint && <p className="mt-3 text-[14px] text-soft">{hint}</p>}
        {afterCard}

        {/* Heute-Liste (Bündel 11): die Starts des Tages als ruhige
            Zeilen — Start, Pausen, Stopp, jeder mit Standort-Kurzinfo. */}
        {todayCards.length > 0 && (
          <div className="mt-10">
            <h2 className="text-section font-bold tracking-tight">{tr("common.today")}</h2>
            <div className="mt-3 flex flex-col gap-3">
              {todayCards.map(({ shift: s, events }) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSheetShiftId(s.id)}
                  className="press block w-full rounded-card bg-white p-5 text-left card-soft transition active:scale-[0.99]"
                >
                  {/* Objekt-Container (Stefan, 13.12.2026): jede Schicht
                      steht im Container ihres Objekts — groß das Foto
                      oder Zeichen, Name und Adresse; ohne Objekt die
                      Tageszeit als Zeichen. */}
                  <header>
                    <ObjectHead
                      name={s.label || undefined}
                      size={56}
                      fallback={<ShiftGlyph part={shiftPart(s.startAt)} size={56} />}
                      title={s.label || shiftTitle(s)}
                      address={s.label ? sites.find((x) => x.name.toLowerCase() === s.label!.trim().toLowerCase())?.address : undefined}
                      alt={s.label ? undefined : tr("shift.noObject")}
                      right={
                        <span
                          className={`shrink-0 self-start rounded-full px-3 py-1 text-[14px] font-bold tabular-nums ${
                            s.status === "running" ? "bg-primary-faint text-primary" : "bg-ink/[0.06] text-ink dark:bg-white/10"
                          }`}
                        >
                          {s.status === "running" ? tr("shift.runningShort") : formatDuration(netMs(s))}
                        </span>
                      }
                    />
                  </header>
                  {/* Zeitstrahl (Stefan, 13.12.2026): keine Kleinst-Zeilen mehr —
                      ein Balken von Start bis Stopp (Arbeit grün, Pausen grau),
                      darunter genau EINE Zeile in h3-Größe. */}
                  {(() => {
                    const t0 = new Date(s.startAt).getTime();
                    const t1 = s.endAt ? new Date(s.endAt).getTime() : nowMs;
                    const span = Math.max(1, t1 - t0);
                    const pct = (t: number) => `${(Math.min(Math.max(t - t0, 0), span) / span) * 100}%`;
                    const ended = s.status !== "running";
                    return (
                      <div className="mt-4">
                        {!ended && (
                          <div className="tl-bar is-running">
                            {(s.breaks || []).map((br) => {
                              const bs = new Date(br.startAt).getTime();
                              const be = br.endAt ? new Date(br.endAt).getTime() : t1;
                              return (
                                <span
                                  key={br.id}
                                  className="tl-pause"
                                  style={{ left: pct(bs), width: `calc(${pct(be)} - ${pct(bs)})` }}
                                />
                              );
                            })}
                          </div>
                        )}
                        <h3 className={`${ended ? "" : "mt-3 "}text-[17px] font-bold tabular-nums tracking-tight`}>
                          {clockTime(s.startAt)} {tr("absence.until")} {s.endAt ? tr("shift.clock", { time: clockTime(s.endAt) }) : tr("shift.now")}
                          {(s.breaks || []).length > 0 ? `, ${s.breaks.length === 1 ? tr("shift.oneBreak") : tr("shift.nBreaks", { n: s.breaks.length })}` : ""}
                        </h3>
                        {ended && (
                          <p className="se-done">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                            Beendet und gesichert
                            <span>Antippen: ändern oder neu starten</span>
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      <ShiftSheet
        shift={allShifts.find((x) => x.id === sheetShiftId) || null}
        onClose={() => setSheetShiftId(null)}
        locText={(sh, geo) => stampLocationText(sh, sites, geo)}
        activeId={active?.id}
        busy={busy}
        onStart={(l) => {
          setSheetShiftId(null);
          void act("start", l || "");
        }}
        onStop={() => {
          setSheetShiftId(null);
          void act("stop");
        }}
      />

      {/* Schicht-Abschluss: direkt nach dem Schichtende — Zustand + Kurztext */}
      {closeoutFor && (
        <section className="animate-rise mt-8 rounded-panel bg-white p-5 ring-1 ring-line lg:mt-0">
          <h2 className="text-section font-bold tracking-tight">Wie war es?</h2>
          <div className="mt-4 flex gap-1.5">
            {CONDITIONS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCloseoutCondition(c)}
                className={`flex-1 rounded-full px-2 py-2.5 text-[14px] font-semibold transition ${
                  closeoutCondition === c ? "sel-on" : "bg-fill text-soft hover:text-ink"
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

      {/* Session-Story der laufenden Session — im Fluss unter den Aktionen */}
      {active && (
        <section className="mt-12 lg:mt-10">
          <h2 className="text-section font-bold tracking-tight">Momente dieser Schicht</h2>
          <div className="mt-4">
            <StoryCapture shift={active} onChanged={onChanged} />
          </div>
          {active.story && active.story.length > 0 && (
            <div className="mt-4">
              <StoryTimeline
                moments={active.story}
                onRemove={async (momentId) => {
                  await fetch("/api/shifts", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ id: active.id, action: "removeStory", momentId }),
                  }).catch(() => null);
                  await onChanged();
                }}
              />
            </div>
          )}
        </section>
      )}

      </>)}
      {/* Historie — nur anzeigen, wenn es Schichten gibt (Stefan,
          15:27 Uhr: keine leeren Abschnitte). */}
      {part !== "start" && done.length > 0 && (
      <section className="mt-12">
        <h2 className="text-section font-bold tracking-tight">Deine Schichten</h2>
          {/* Kompakt + Liquid-Glass-Verblassen unten (Auftrag Punkt 3):
              Die Liste läuft in einer begrenzten Höhe und blendet am
              unteren Rand weich aus (Maske), statt hart abzuschneiden.
              Zeilen sind auf eine Hauptzeile verdichtet — Dauer + Tag
              + Zeit, höchstens zwei Status-Chips. */}
          <ul className="shift-list mt-4 flex flex-col gap-1 rounded-[30px] p-2">
            {done.slice(0, 14).map((s, i, arr) => {
              const dk = new Date(s.startAt).toDateString();
              const newDay = i === 0 || new Date(arr[i - 1].startAt).toDateString() !== dk;
              const daySum = newDay
                ? arr.filter((x) => new Date(x.startAt).toDateString() === dk).reduce((t, x) => t + netMs(x), 0)
                : 0;
              return (
              <Fragment key={s.id}>
              {/* Nach Tagen gruppiert (13.12.2026, „besser klarer"): der
                  Tag steht einmal als Zeile mit Summe, die Schichten
                  darunter tragen nur noch die Uhrzeit — nichts wird
                  abgeschnitten. */}
              {newDay && (
                <li className={`flex items-baseline justify-between px-3 pb-1 ${i === 0 ? "pt-2" : "pt-5"}`} aria-hidden>
                  <span className="text-[15px] font-bold tracking-tight">{dayHead(s.startAt)}</span>
                  <span className="text-[14px] font-semibold tabular-nums text-soft">{formatDuration(daySum)}</span>
                </li>
              )}
              <li className="rounded-[24px]">
                {/* Eine Zeile je Schicht (13.12.2026): Objekt-Zeichen, Ort und
                    Tag, rechts die Dauer; die ganze Zeile klappt die Details auf. */}
                <button
                  type="button"
                  onClick={() => setDetailOpenId(detailOpenId === s.id ? null : s.id)}
                  aria-expanded={detailOpenId === s.id}
                  className="flex w-full items-center gap-2.5 rounded-[24px] px-2.5 py-3 text-left transition active:scale-[0.99]"
                >
                  <ObjectIcon name={s.label || "Schicht"} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[16.5px] font-bold tracking-tight">{s.label || "Schicht"}</span>
                      {s.approval?.status === "freigegeben" && (
                        <span aria-label="Freigegeben" className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-live text-white">
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                        </span>
                      )}
                      {s.approval?.status === "zurueck" && (
                        <span className="shrink-0 rounded-full px-2 py-0.5 text-[14px] font-bold tg tg-violet">Zurückgeschickt</span>
                      )}
                    </span>
                    <span className="mt-0.5 block truncate text-[14px] font-medium text-soft">
                      {clockTime(s.startAt)}–{s.endAt ? clockTime(s.endAt) : "läuft"}{s.endAt ? " Uhr" : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-[17px] font-bold tabular-nums tracking-tight">{formatDuration(netMs(s))}</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 text-faint transition-transform duration-300 ${detailOpenId === s.id ? "rotate-90" : ""}`}><path d="M9 5l7 7-7 7" /></svg>
                </button>
                <div className="px-3">
                {detailOpenId === s.id && (
                <div className="pb-4">
                {/* Schicht-Detail neu (13.12.2026, Stefan: „ganz anders, besser"):
                    oben die Zeitspanne groß mit einer Zeitleiste (Arbeit grün,
                    Pausen violett), drei Kennzahlen, darunter Siegel und
                    Standort als ruhige Kapseln, dann vier Kacheln für den
                    Arbeitsschein — genau ein Feld ist offen. Keine Labels
                    über Gruppen, keine Linien. */}
                <div className="sd-hero rounded-[22px] bg-fill/60 px-4 pb-4 pt-4">
                  <p className="text-[27px] font-extrabold leading-none tracking-[-0.035em] tabular-nums">
                    {clockTime(s.startAt)} – {s.endAt ? clockTime(s.endAt) : "…"}
                    <span className="ml-1.5 text-[17px] font-bold text-soft">Uhr</span>
                  </p>
                  <p className="mt-1.5 text-[15px] font-semibold text-soft">
                    {new Date(s.startAt).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}
                    {sollFor(s) ? `, geplant ${sollFor(s)!.von}${sollFor(s)!.bis ? `–${sollFor(s)!.bis}` : ""} Uhr` : ""}
                  </p>
                  <ShiftBar shift={s} />
                  <div className={`mt-4 grid gap-2 ${driveMsTotal(s) > 0 ? "grid-cols-3" : "grid-cols-2"}`}>
                    <div className="rounded-2xl bg-paper px-3.5 py-3">
                      <p className="text-[20px] font-extrabold tabular-nums tracking-tight">{formatDuration(netMs(s))}</p>
                      <p className="mt-0.5 text-[14px] font-semibold text-soft">
                        Bezahlt{sollFor(s)?.dauerMs != null ? `, Soll ${formatDuration(sollFor(s)!.dauerMs!)}` : ""}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-paper px-3.5 py-3">
                      <p className="text-[20px] font-extrabold tabular-nums tracking-tight">{formatDuration(breakMsTotal(s))}</p>
                      <p className="mt-0.5 text-[14px] font-semibold text-soft">Pause{s.breakMinutesFixed ? ", pauschal" : ""}</p>
                    </div>
                    {driveMsTotal(s) > 0 && (
                      <div className="rounded-2xl bg-paper px-3.5 py-3">
                        <p className="text-[20px] font-extrabold tabular-nums tracking-tight">{formatDuration(driveMsTotal(s))}</p>
                        <p className="mt-0.5 text-[14px] font-semibold text-soft">Fahrzeit</p>
                      </div>
                    )}
                  </div>
                  {(s.breaks || []).length > 0 && (
                    <ul className="mt-3 flex flex-col gap-1">
                      {(s.breaks || []).map((b) => (
                        <li key={b.id} className="flex items-center gap-2 text-[14px] font-semibold text-soft">
                          <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: "var(--color-pause)" }} aria-hidden />
                          Pause {clockTime(b.startAt)}–{b.endAt ? clockTime(b.endAt) : "…"} Uhr
                          {b.endAt ? `, ${formatDuration(new Date(b.endAt).getTime() - new Date(b.startAt).getTime())}` : ""}
                        </li>
                      ))}
                    </ul>
                  )}
                  {s.closeout && (
                    <p className="mt-3 text-[14px] font-semibold text-soft">
                      Abschluss: <span className="text-ink">{CONDITION_LABELS[s.closeout.condition]}</span>
                      {s.closeout.note ? ` „${s.closeout.note}"` : ""}
                    </p>
                  )}
                  {s.geoFlag && (
                    <p className="mt-2 text-[14px] font-semibold leading-snug text-warn">
                      Start {s.geoFlag.distanceM} m von „{s.geoFlag.siteName}" entfernt (Radius {s.geoFlag.radiusM} m)
                    </p>
                  )}
                  {s.approval?.status === "zurueck" && s.approval.comment && (
                    <p className="mt-2 text-[14px] font-semibold leading-snug text-warn">Zurückgeschickt: „{s.approval.comment}"</p>
                  )}
                </div>

                {/* Siegel und Standort als Kapseln statt roher Koordinaten. */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-fill/60 px-3 py-1.5 text-[14px] font-semibold">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--color-live)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" /><path d="M9 12l2 2 4-4.5" />
                    </svg>
                    Fälschungssicher
                  </span>
                  {s.startGeo && (
                    <a href={osmPointUrl(s.startGeo.lat, s.startGeo.lng)} target="_blank" rel="noreferrer" title={coordsText(s.startGeo)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-fill/60 px-3 py-1.5 text-[14px] font-semibold transition active:scale-95">
                      <PinIcon /> Start-Ort
                    </a>
                  )}
                  {s.endGeo && (
                    <a href={osmPointUrl(s.endGeo.lat, s.endGeo.lng)} target="_blank" rel="noreferrer" title={coordsText(s.endGeo)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-fill/60 px-3 py-1.5 text-[14px] font-semibold transition active:scale-95">
                      <PinIcon /> Stopp-Ort
                    </a>
                  )}
                  {s.lateEntry && <span className="rounded-full bg-fill/60 px-3 py-1.5 text-[14px] font-semibold">Nachgetragen</span>}
                  {s.offline && (
                    <span className="rounded-full bg-fill/60 px-3 py-1.5 text-[14px] font-semibold">
                      Offline erfasst{s.id.startsWith("offline-") ? ", wird abgeglichen" : ""}
                    </span>
                  )}
                </div>
                {s.note && <p className="mt-3 text-[15px] font-medium text-soft">„{s.note}"</p>}

                {s.story && s.story.length > 0 && (
                  <>
                    <button
                      onClick={() => setStoryOpenId(storyOpenId === s.id ? null : s.id)}
                      className="mt-3 text-[14px] font-semibold text-ink transition hover:opacity-70"
                    >
                      {s.story.length} {s.story.length === 1 ? "Moment" : "Momente"} {storyOpenId === s.id ? "ausblenden" : "ansehen"}
                    </button>
                    {storyOpenId === s.id && (
                      <div className="mt-4">
                        <StoryTimeline moments={s.story} />
                      </div>
                    )}
                  </>
                )}

                {/* Arbeitsschein: vier Kacheln, darunter genau ein offenes Feld. */}
                <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
                  <a href={`/api/shifts/report?id=${s.id}`} target="_blank" rel="noreferrer" className="sd-tile">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/icons3d/dokumente.png" alt="" className="h-9 w-9 object-contain" />
                    <span className="mt-2 block text-[16px] font-bold tracking-tight">Arbeitsschein</span>
                    <span className="block truncate text-[14px] font-semibold text-soft">PDF ansehen</span>
                  </a>
                  <button type="button" onClick={() => openPanel(s, "send")} aria-expanded={sendOpenId === s.id} className={`sd-tile ${sendOpenId === s.id ? "is-on" : ""}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/icons3d/chat.png" alt="" className="h-9 w-9 object-contain" />
                    <span className="mt-2 block text-[16px] font-bold tracking-tight">Senden</span>
                    <span className="block truncate text-[14px] font-semibold text-soft">
                      {s.storyReport ? `An ${s.storyReport.sentTo}` : "Mail, Teilen"}
                    </span>
                  </button>
                  <button type="button" onClick={() => openPanel(s, "self")} aria-expanded={empSignOpenId === s.id} className={`sd-tile ${empSignOpenId === s.id ? "is-on" : ""}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/icons3d/vertrag.png" alt="" className="h-9 w-9 object-contain" />
                    <span className="mt-2 flex items-center gap-1.5 text-[16px] font-bold tracking-tight">
                      Unterschrift{s.employeeSignature && <Check />}
                    </span>
                    <span className="block truncate text-[14px] font-semibold text-soft">
                      {s.employeeSignature ? s.employeeSignature.name : "Von dir"}
                    </span>
                  </button>
                  <button type="button" onClick={() => openPanel(s, "kunde")} aria-expanded={signOpenId === s.id} className={`sd-tile ${signOpenId === s.id ? "is-on" : ""}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/icons3d/freigabe.png" alt="" className="h-9 w-9 object-contain" />
                    <span className="mt-2 flex items-center gap-1.5 text-[16px] font-bold tracking-tight">
                      Kunde{s.signature && <Check />}
                    </span>
                    <span className="block truncate text-[14px] font-semibold text-soft">
                      {s.signature ? s.signature.name : "Vor Ort"}
                    </span>
                  </button>
                </div>

                {sendOpenId === s.id && (
                  <div className="sd-panel mt-2 rounded-[22px] bg-fill/60 p-3">
                    <div className="flex gap-2">
                      <input
                        value={reportTo[s.id] || ""}
                        onChange={(e) => setReportTo((prev) => ({ ...prev, [s.id]: e.target.value }))}
                        onKeyDown={(e) => { if (e.key === "Enter") void sendReport(s); }}
                        placeholder="E-Mail des Kunden"
                        inputMode="email"
                        autoFocus
                        className="min-w-0 flex-1 rounded-2xl bg-paper px-4 py-3 text-[16px] font-medium outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/40"
                        aria-label="Empfänger für den Arbeitsschein"
                      />
                      <button
                        onClick={() => sendReport(s)}
                        disabled={busy || !(reportTo[s.id] || "").trim()}
                        className="shrink-0 rounded-full bg-ink px-5 py-3 text-[15px] font-bold text-paper transition active:scale-95 disabled:opacity-40"
                      >
                        Senden
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void shareReport(s)}
                      className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl bg-paper py-3 text-[15px] font-bold transition active:scale-[0.98]"
                    >
                      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M6 12v7a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-7" />
                      </svg>
                      Übers Handy teilen
                    </button>
                    {reportNote[s.id] && <p className="mt-2.5 px-1 text-[14px] font-semibold text-soft">{reportNote[s.id]}</p>}
                    {s.storyReport && !reportNote[s.id] && (
                      <p className="mt-2.5 px-1 text-[14px] font-semibold text-soft">
                        Zuletzt an {s.storyReport.sentTo} am{" "}
                        {new Date(s.storyReport.sentAt).toLocaleDateString("de-DE", { day: "numeric", month: "long" })}
                      </p>
                    )}
                  </div>
                )}

                {empSignOpenId === s.id && (
                  <div className="sd-panel mt-2 rounded-[22px] bg-fill/60 p-3">
                    {s.employeeSignature && (
                      <div className="mb-3 flex items-center gap-3 px-1">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={s.employeeSignature.imageUrl} alt={`Unterschrift von ${s.employeeSignature.name}`} className="h-12 rounded-xl bg-paper px-2 py-1" />
                        <p className="text-[14px] font-semibold text-soft">
                          {new Date(s.employeeSignature.signedAt).toLocaleDateString("de-DE", { day: "numeric", month: "long" })}, unten neu unterschreiben
                        </p>
                      </div>
                    )}
                    <input
                      value={empSignName[s.id] || ""}
                      onChange={(e) => setEmpSignName((prev) => ({ ...prev, [s.id]: e.target.value }))}
                      placeholder="Dein Name"
                      className="mb-2.5 w-full rounded-2xl bg-paper px-4 py-3 text-[16px] font-medium outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/40"
                      aria-label="Dein Name"
                    />
                    <SignaturePad onSave={(dataUrl) => saveEmployeeSignature(s, dataUrl)} busy={busy} />
                  </div>
                )}

                {signOpenId === s.id && (
                  <div className="sd-panel mt-2 rounded-[22px] bg-fill/60 p-3">
                    {s.signature && (
                      <div className="mb-3 flex items-center gap-3 px-1">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={s.signature.imageUrl} alt={`Unterschrift von ${s.signature.name}`} className="h-12 rounded-xl bg-paper px-2 py-1" />
                        <p className="text-[14px] font-semibold text-soft">
                          {new Date(s.signature.signedAt).toLocaleDateString("de-DE", { day: "numeric", month: "long" })}, unten neu unterschreiben
                        </p>
                      </div>
                    )}
                    <input
                      value={signName[s.id] || ""}
                      onChange={(e) => setSignName((prev) => ({ ...prev, [s.id]: e.target.value }))}
                      placeholder="Name des Kunden"
                      className="mb-2.5 w-full rounded-2xl bg-paper px-4 py-3 text-[16px] font-medium outline-none placeholder:text-faint focus:ring-2 focus:ring-ink/40"
                      aria-label="Name des Kunden"
                    />
                    <SignaturePad onSave={(dataUrl) => saveSignature(s, dataUrl)} busy={busy} />
                    {signNote[s.id] && <p className="mt-2 px-1 text-[14px] font-semibold text-soft">{signNote[s.id]}</p>}
                  </div>
                )}

                {driveOpenId === s.id && (
                  <div className="sd-panel mt-2 rounded-[22px] bg-fill/60 p-3">
                    <div className="flex items-center gap-2">
                      <TimeInput  aria-label="Fahrt von" value={driveFrom[s.id] || ""}
                        onChange={(e) => setDriveFrom((prev) => ({ ...prev, [s.id]: e.target.value }))}
                        className="min-w-0 flex-1 rounded-2xl bg-paper px-3 py-3 text-[16px] font-semibold tabular-nums outline-none focus:ring-2 focus:ring-ink/40" />
                      <span className="text-[15px] font-semibold text-soft">bis</span>
                      <TimeInput  aria-label="Fahrt bis" value={driveTo[s.id] || ""}
                        onChange={(e) => setDriveTo((prev) => ({ ...prev, [s.id]: e.target.value }))}
                        className="min-w-0 flex-1 rounded-2xl bg-paper px-3 py-3 text-[16px] font-semibold tabular-nums outline-none focus:ring-2 focus:ring-ink/40" />
                    </div>
                    <button
                      onClick={() => addDriveRetro(s)}
                      disabled={busy || !driveFrom[s.id] || !driveTo[s.id]}
                      className="mt-2 w-full rounded-full bg-ink py-3 text-[15px] font-bold text-paper transition active:scale-[0.98] disabled:opacity-40"
                    >
                      Fahrzeit eintragen
                    </button>
                    {driveNote[s.id] && <p className="mt-2 px-1 text-[14px] font-semibold text-soft">{driveNote[s.id]}</p>}
                  </div>
                )}

                {editId !== s.id && (
                  <div className="mt-3 flex items-center gap-5 px-1">
                    <button
                      onClick={() => openPanel(s, "drive")}
                      className={`text-[14px] font-semibold transition hover:text-ink ${driveOpenId === s.id ? "text-ink" : "text-soft"}`}
                    >
                      Fahrzeit nachtragen
                    </button>
                    <button onClick={() => startEdit(s)} className="text-[14px] font-semibold text-soft transition hover:text-ink">
                      Bearbeiten
                    </button>
                  </div>
                )}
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
                ) : null}
                </div>
                )}
                </div>
              </li>
              </Fragment>
              );
            })}
          </ul>
      </section>
      )}
    </div>
  );
}
