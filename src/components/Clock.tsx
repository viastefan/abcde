"use client";


import { createPortal } from "react-dom";
import { everyActive } from "@/lib/active";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { enqueueStamp, flushQueue, loadQueue, type QueuedStamp } from "@/lib/offlinequeue";
import { patchShiftWithRetry } from "@/lib/shiftaction";
import { coordsText, distanceMeters, osmPointUrl, siteMatchFor } from "@/lib/geo";
import { getActiveSite, getAutoSwitch, setActiveSite as setActiveSiteContext } from "@/lib/site-context";
import { naechsteMotivation } from "@/lib/motivation";
import { naechsterSchlussSatz } from "@/lib/schichtende";
import { useFreshSites } from "./FreshSite";
import GoogleMap from "./GoogleMap";
import { meldeProblem } from "./ProblemHost";
import Avatar from "./Avatar";
import ObjectIcon from "./ObjectIcon";
import ObjectHead from "./ObjectHead";
import ShiftGlyph, { shiftPart, shiftTitle } from "./ShiftGlyph";
import ShiftSheet from "./ShiftSheet";
import EndClock from "./EndClock";
import StartClock from "./StartClock";
import TimeFix from "./TimeFix";
import StartPlace from "./StartPlace";
import FarStart, { type FarInfo } from "./FarStart";
import NativeConfirm from "./NativeConfirm";
import DayCard, { type DayCrew } from "./DayCard";
import { breakMsTotal, CONDITION_LABELS, driveMsTotal, formatDuration, netMs, type ConditionLevel, type JobSite, type ScheduleEntry, type Shift } from "@/lib/types";
import { serverNow } from "@/lib/servertime";

const CONDITIONS: ConditionLevel[] = ["leicht", "normal", "stark"];
import { StoryCapture, StoryTimeline } from "./SessionStory";
import { useT } from "@/lib/i18n/client";
import { TimeInput } from "./TimeField";
import KiWishes from "./KiWishes";
import StartReleases from "./StartReleases";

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
 * Frisch gemessen, nichts Gemerktes (Stefan, 29.12.2026: am Parkplatz vom Objekt und trotzdem „2,3 km entfernt").
 * Der schnelle Weg darf einen bis zu 30 Sekunden alten Punkt nehmen. Sagt der Server „zu weit weg", messen wir neu,
 * bevor irgendetwas gefragt wird.
 */
export function getGeoFresh(maxMs = 9000): Promise<Geo | undefined> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(undefined);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) }),
      () => resolve(undefined),
      { enableHighAccuracy: true, timeout: maxMs, maximumAge: 0 },
    );
  });
}

/** Pause/Weiter (15.12.2026): höchstens 0,4 s auf den Standort warten, damit der Tipp sofort wirkt. */
async function getGeoQuick(): Promise<Geo | undefined> {
  return Promise.race([
    getGeo(),
    new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), 400)),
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

/**
 * Standort-Pflicht (Stefan, 22.12.2026: „Standort muss an sein, wenn der Mitarbeiter die Schicht startet"):
 * Die Firma verlangt den Standort beim Start von Angestellten (Einstellung der Leitung, Vorgabe: an).
 * `/api/company` sagt mit `mustLocate`, ob das für mich gilt; wer die Firma führt, bleibt frei.
 */
let mustLocateCache: { at: number; value: boolean } | null = null;
export async function mustLocateForStart(): Promise<boolean> {
  if (mustLocateCache && Date.now() - mustLocateCache.at < 60_000) return mustLocateCache.value;
  const d = (await fetch("/api/company", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null)) as { company?: { mustLocate?: boolean } | null } | null;
  // Nicht erreichbar: lieber starten lassen als jemanden wegen des Netzes aussperren.
  if (!d) return false;
  const value = Boolean(d.company?.mustLocate);
  mustLocateCache = { at: Date.now(), value };
  return value;
}
async function geoAllowed(): Promise<boolean> {
  if (!("geolocation" in navigator)) return false;
  try {
    const s = (await navigator.permissions?.query({ name: "geolocation" as PermissionName }))?.state;
    return s === "granted";
  } catch {
    return false;
  }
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
      ctx.strokeStyle = "#050607";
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
  /** „Wo bist du gerade?": vor dem Start ohne Einsatz oder zum Ändern der laufenden Schicht. */
  const [where, setWhere] = useState<"start" | "change" | null>(null);
  const [startNow, setStartNow] = useState<string | null>(() => {
    try {
      const n = sessionStorage.getItem("schifta:start-now");
      if (n) sessionStorage.removeItem("schifta:start-now");
      return n;
    } catch { return null; }
  });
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
  const [sitesLoaded, setSitesLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    const read = async () => {
      const res = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
      if (alive && res?.ok) {
        const company = (await res.json()).company;
        setSites(company?.sites || []);
        setSitesLoaded(Boolean(company));
      }
    };
    void read();
    window.addEventListener("schifta:sites-changed", read);
    return () => {
      alive = false;
      window.removeEventListener("schifta:sites-changed", read);
    };
  }, []);

  /* Plan-Einträge (SOLL) für das Logbuch im Schicht-Detail (Stefan,
     12.12.2026, 11:19 Uhr): Der Abgleich Ist/Soll kommt aus dem
     Dienstplan desselben Tages — ohne Plan-Eintrag zeigt das Logbuch
     ehrlich nur die Ist-Werte. */
  const [planEntries, setPlanEntries] = useState<ScheduleEntry[]>([]);
  const [planLoaded, setPlanLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    const read = async () => {
      const res = await fetch("/api/schedule", { cache: "no-store" }).catch(() => null);
      if (alive && res?.ok) setPlanEntries(((await res.json()).entries || []) as ScheduleEntry[]);
      if (alive) setPlanLoaded(true);
    };
    void read();
    window.addEventListener("schifta:live-tick", read);
    window.addEventListener("schifta:schedule-changed", read);
    return () => {
      alive = false;
      window.removeEventListener("schifta:live-tick", read);
      window.removeEventListener("schifta:schedule-changed", read);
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
  /** Hier erfolgreich beendete Schichten (id → Zeitpunkt), bis der Server-Stand nachzieht. */
  const [stopped, setStopped] = useState<Record<string, string>>({});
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
    // Gerade beendet, aber die Ablage liefert für Sekunden noch den alten Stand (Stefan, 25.12.2026:
    // „Schicht beenden geht nicht"): Die Karte zeigte weiter „läuft" und „Wird beendet …", obwohl der
    // Server das Ende gespeichert hatte. Was hier erfolgreich beendet wurde, gilt sofort als beendet.
    for (const [id, at] of Object.entries(stopped)) {
      const target = byId.get(id);
      if (target && target.status !== "done") {
        target.status = "done";
        target.endAt = at;
        const open = target.breaks.find((b) => !b.endAt);
        if (open) open.endAt = at;
      }
    }
    return [...byId.values()].sort((a, b) => b.startAt.localeCompare(a.startAt));
  }, [shifts, queue, stopped]);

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
  const [pickedEntry, setPickedEntry] = useState("");
  /** Im Fenster gewähltes Objekt: steht groß da, startet aber erst mit der Taste. */
  const [chosen, setChosen] = useState("");
  const freshData = useFreshSites(Boolean(isAdminUser));
  const showRecent = !active && todayMs > 0 && lastEndMs > 0 && Date.now() - lastEndMs < 60 * 60 * 1000;
  useEffect(() => {
    if (!showRecent) return;
    const left = 60 * 60 * 1000 - (Date.now() - lastEndMs);
    const t = window.setTimeout(() => bumpIdle((n) => n + 1), Math.max(1000, left + 500));
    return () => window.clearTimeout(t);
  }, [showRecent, lastEndMs]);

  /** Start in die Offline-Schlange legen (Netzfehler) und ehrlich melden. */
  function queueOffline(kind: "start" | "pause" | "resume" | "stop", geo: Geo | undefined, startLabel?: string, early?: string) {
    const at = new Date().toISOString();
    if (kind === "start") {
      enqueueStamp({ kind, at, label: (startLabel ?? label) || undefined, geo });
      setLabel("");
    } else if (active) {
      enqueueStamp({
        kind,
        at,
        geo,
        earlyReason: early,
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

  /** Falsches Objekt erwischt: laufende Schicht umhängen, die Zeit läuft weiter. */
  async function moveShift(name: string) {
    if (!active || !name || name === active.label) return;
    setHint("");
    const r = await fetch("/api/shifts", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: active.id, action: "edit", label: name }) }).catch(() => null);
    if (!r?.ok) setHint(((await r?.json().catch(() => null)) as { error?: string } | null)?.error || tr("wo.fail"));
    try { await onChanged(); } catch { /* der nächste Takt holt es nach */ }
  }

  // „Schicht hier starten" am Objekt: sofort loslegen, ohne zweiten Tipp.
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => {
    if (!startNow) return;
    const name = startNow;
    setStartNow(null);
    void (async () => {
      try { await onChanged(); } catch { /* dann entscheidet der Server */ }
      window.setTimeout(() => {
        if (activeRef.current) setHint(tr("wo.running"));
        else askToStart(name);
      }, 60);
    })();
    // Nur einmal beim Öffnen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startNow]);

  /** Schicht starten fragt immer kurz nach (Stefan, 18.12.2026): ein Tipp zu viel startet sonst die Zeit. */
  const [askStart, setAskStart] = useState<{ label?: string } | null>(null);
  const closeStart = useCallback(() => setAskStart(null), []);
  /** Beenden fragt überall gleich nach (EndClock), auch am Rechner. */
  const [askEnd, setAskEnd] = useState(false);
  const closeEnd = useCallback(() => setAskEnd(false), []);
  /** Standort-Pflicht nicht erfüllt: Hinweis statt Start. */
  const [locBlock, setLocBlock] = useState(false);
  /** Der Server startet nur am Objekt (lib/startgate): das Blatt fragt nach. */
  const [far, setFar] = useState<FarInfo | null>(null);
  /** „Sag mir Bescheid, wenn ich da bin": Objekt, auf das wir warten. */
  const [arrive, setArrive] = useState<{ label: string; site: string; limitM: number } | null>(null);
  const [there, setThere] = useState<string | null>(null);
  // Warten auf die Ankunft: der Standort bleibt dabei auf dem Gerät. Gestartet wird erst mit dem Tipp auf „Starten".
  useEffect(() => {
    if (!arrive || !("geolocation" in navigator)) return;
    const s = sites.find((x) => x.name.toLowerCase() === arrive.site.toLowerCase());
    if (!s || (!s.lat && !s.lng)) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const d = distanceMeters({ lat: pos.coords.latitude, lng: pos.coords.longitude }, s);
        if (d - Math.min(pos.coords.accuracy || 0, 250) <= arrive.limitM) { setThere(arrive.label); setArrive(null); }
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 15000 },
    );
    const stop = window.setTimeout(() => setArrive(null), 3 * 3600_000);
    return () => { navigator.geolocation.clearWatch(id); window.clearTimeout(stop); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrive]);
  function askToStart(startLabel?: string) {
    setAskStart({ label: startLabel });
  }

  async function act(kind: "start" | "pause" | "resume" | "stop", startLabel?: string, extra?: { far?: { why: string; note?: string }; unplanned?: boolean; early?: string }) {
    const useLabel = startLabel !== undefined ? startLabel : label;
    setBusy(true);
    setHint("");
    setLocBlock(false);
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
      const geo = kind === "start" ? await getGeoForStart() : kind === "stop" ? await getGeoFast() : await getGeoQuick();
      // Pflicht der Firma: ohne erlaubten Standort startet ein Angestellter keine Schicht.
      // Ist er erlaubt und kommt nur kein Punkt (Keller, Tiefgarage), startet die Schicht trotzdem.
      if (kind === "start" && !geo && (await mustLocateForStart()) && !(await geoAllowed())) {
        setLocBlock(true);
        return;
      }
      if (!geo && kind !== "pause" && kind !== "resume") setHint("Ohne Standort erfasst.");
      // KEINE Geräte-Zeit mitschicken (Timer-Logik, 12.12.2026,
      // 19:26 Uhr): Online-Start/Pause/Stopp bekommen ihren Zeit-
      // stempel vom SERVER — die Geräte-Uhr ist keine Wahrheit mehr.
      // Nur die Offline-Schlange (flushQueue) übergibt ihre erfasste
      // Geräte-Zeit, ausdrücklich als offlineCapture markiert.
      let res: Response | null = null;
      let networkFail = false;
      try {
        if (kind === "start") {
          // Start von einem Einsatz im Plan: der Server prüft, dass er heute dran ist.
          const planned = extra?.unplanned ? undefined : planEntries.find((e) => e.id === pickedEntry && entryName(e).toLowerCase() === (useLabel || "").trim().toLowerCase());
          const send = (g: Geo | undefined) =>
            fetch("/api/shifts", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ geo: g, label: useLabel, ...(planned ? { entryId: planned.id } : {}), ...(extra?.far ? { far: extra.far } : {}) }),
            });
          res = await send(geo);
          // „Zu weit weg" oder „kein Standort": erst frisch messen und noch einmal fragen, bevor das Blatt aufgeht.
          if (res.status === 409) {
            const why = (await res.clone().json().catch(() => null)) as { reason?: string } | null;
            if (why?.reason === "too-far" || why?.reason === "need-location") {
              const again = await getGeoFresh();
              if (again && (!geo || again.lat !== geo.lat || again.lng !== geo.lng || (again.accuracy || 0) < (geo.accuracy || 0))) res = await send(again);
            }
          }
        } else if (active) {
          if (active.id.startsWith("offline-")) {
            // Schicht existiert nur auf dem Gerät — direkt in die Schlange.
            queueOffline(kind, geo, useLabel, extra?.early);
            return;
          }
          res = await patchShiftWithRetry({ id: active.id, action: kind, geo, ...(kind === "stop" && extra?.early ? { earlyReason: extra.early } : {}) });
          if (!res) networkFail = true;
        }
      } catch {
        networkFail = true;
      }
      if (networkFail) {
        queueOffline(kind, geo, useLabel, extra?.early);
      } else if (res && !res.ok) {
        const errData = (await res.json().catch(() => null)) as { error?: string; reason?: string; site?: string; distanceM?: number; limitM?: number; lead?: boolean; date?: string } | null;
        // Nicht am Objekt, kein Standort, Einsatz an einem anderen Tag: das Blatt fragt nach (FarStart).
        if (kind === "start" && res.status === 409 && (errData?.reason === "too-far" || errData?.reason === "need-location" || errData?.reason === "not-today")) {
          setFar({ reason: errData.reason, label: useLabel || "", site: errData.site, distanceM: errData.distanceM, limitM: errData.limitM, lead: errData.lead, date: errData.date });
        }
        // Läuft schon eine Schicht (doppelt getippt, anderes Gerät): einfach den echten Stand zeigen.
        else if (res.status === 409 || (res.status === 400 && errData?.error?.startsWith("Aktion passt nicht"))) void onChanged();
        else meldeProblem({ error: errData?.error || "Der Server hat nicht geantwortet, wie er soll.", where: kind === "start" ? "Schicht starten" : kind === "stop" ? "Schicht beenden" : "Pause", retry: () => void act(kind, startLabel) });
      } else if (res?.ok) {
      if (kind === "start") {
        setFar(null);
        setArrive(null);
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
        const stoppedId = active.id;
        setStopped((m) => ({ ...m, [stoppedId]: new Date().toISOString() }));
        manualStopAt.current = Date.now();
        // Feierabend-Pop-up (Stefan, 12.12.2026, 11:17/11:20 Uhr):
        // „Endlich geschafft!" + immer anderer Abschluss-Satz + Iris
        // + Vertrauens-Siegel (ShiftEndOverlay in der AppShell).
        // Spiel-Rückmeldung der Schicht (Coins/Level/Pokale) feiern.
        const data = (await res.clone().json().catch(() => null)) as {
          seal?: { no: number; checksum: string };
          game?: { coinsAwarded: number; levelUp: boolean; level: { name: string }; newTrophies: { title: string }[] };
        } | null;
        window.dispatchEvent(
          new CustomEvent("schifta:schichtende", {
            detail: { satz: naechsterSchlussSatz(), offline: false, dur: formatDuration(netMs(active)), where: active.label || undefined, seal: data?.seal },
          }),
        );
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
        // Nicht auf das Neuladen warten: Hängt es, blieb die Taste gesperrt. Höchstens 3 s, danach läuft es im Hintergrund weiter.
        const again = () => { void Promise.resolve().then(onChanged).catch(() => undefined); };
        try {
          await Promise.race([onChanged(), new Promise((r) => window.setTimeout(r, 3000))]);
        } catch { /* Refetch-Fehler ignorieren */ }
        if (kind === "stop") { window.setTimeout(again, 2500); window.setTimeout(again, 7000); }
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
    const iv = everyActive(() => void poll(), 30000, true);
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
    const iv = everyActive(() => void load(), 60000);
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
            label: tr("weit.you"),
            sub: liveOptIn && livePos ? "Live-Standort" : "Start-Standort",
            live: Boolean(liveOptIn && livePos),
            href: osmPointUrl(ownPos.lat, ownPos.lng),
          },
        ]
      : []),
    ...(activeSite && (activeSite.lat || activeSite.lng)
      ? [
          {
            id: "site",
            lat: activeSite.lat,
            lng: activeSite.lng,
            label: activeSite.name,
            sub: activeSite.address || "Objekt",
            color: atSite ? "#4b9bf0" : "#121314",
            href: osmPointUrl(activeSite.lat, activeSite.lng),
          },
        ]
      : []),
  ];

  /* Einsätze von heute (wie TodayContainer in der App): der laufende, sonst der
     gewählte, sonst der nächste offene steht groß in der Karte. */
  const entryName = (e: ScheduleEntry) => (e.label || e.title || "").trim();
  const dayKeyNow = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  })();
  const todayEntries = planEntries.filter((p) => p.date === dayKeyNow).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const doneToday = new Set(
    allShifts
      .filter((s) => s.status === "done" && s.label && new Date(s.startAt).toDateString() === new Date().toDateString())
      .map((s) => s.label!.trim().toLowerCase()),
  );
  const endedToday = allShifts
    .filter((s) => s.status === "done" && s.endAt && new Date(s.endAt).toDateString() === new Date().toDateString())
    .map((s) => ({ id: s.id, name: s.label?.trim() || "", startAt: s.startAt, endAt: s.endAt! }));
  /* Jede beendete Schicht hakt genau EINEN Einsatz ab, und nur einen, den es da schon gab.
     Teilt die Leitung danach denselben Ort noch einmal ein, steht er frisch hier. */
  const doneIds = new Set<string>();
  for (const s of [...endedToday].sort((a, b) => a.startAt.localeCompare(b.startAt))) {
    const hit = todayEntries.find((e) => !doneIds.has(e.id) && entryName(e).toLowerCase() === s.name.toLowerCase() && (!e.createdAt || e.createdAt <= s.endAt));
    if (hit) doneIds.add(hit.id);
  }
  const isOpenEntry = (e: ScheduleEntry) => !doneIds.has(e.id);
  /** Was jetzt dran ist, kommt vor dem, dessen Zeit schon um ist. */
  const hmNow = new Date().toTimeString().slice(0, 5);
  const nextOpen = todayEntries.find((e) => isOpenEntry(e) && (!e.endTime || e.endTime < e.startTime || e.endTime > hmNow)) || todayEntries.find(isOpenEntry) || null;
  const currentEntry: ScheduleEntry | null = active
    ? todayEntries.find((e) => entryName(e).toLowerCase() === (activeObjectName || "").trim().toLowerCase()) || null
    : todayEntries.find((e) => e.id === pickedEntry && isOpenEntry(e)) || (label.trim() && (chosen === label || !doneToday.has(label.trim().toLowerCase())) && !todayEntries.some((e) => entryName(e).toLowerCase() === label.trim().toLowerCase()) ? null : nextOpen);

  const freshSpot = freshData.sites[0]?.lat ? freshData.sites[0] : null;

  /* Vor dem Start: Zeigt das Eingabe-Label auf ein bekanntes Objekt,
     steht dessen Karte schon oben (Orientierung vor dem Start). */
  const preSite =
    !active && (currentEntry || label.trim())
      ? sites.find((s) => s.name.toLowerCase() === (currentEntry ? entryName(currentEntry) : label.trim()).toLowerCase()) || null
      : null;
  const mapMarkers =
    clockMarkers.length > 0
      ? clockMarkers
      : preSite && (preSite.lat || preSite.lng)
        ? [
            {
              id: "site",
              lat: preSite.lat,
              lng: preSite.lng,
              label: preSite.name,
              sub: preSite.address || "Objekt",
              color: "#121314",
              href: osmPointUrl(preSite.lat, preSite.lng),
            },
          ]
        : [];

  /* Auto-Switch (Stefan, 20:27 Uhr): Läuft eine Schicht in einem
     anderen Projekt als dem angezeigten, wechselt die Kopfzeile
     automatisch dorthin — wenn der Schalter an ist. Manuelles
     Wechseln bleibt jederzeit möglich und gilt bis zum nächsten
     Einsatz in einem anderen Projekt. */
  const dayCrew: DayCrew[] = active
    ? crew.filter((m) => m.live).map((m) => ({ name: m.name, email: m.email, avatarUrl: m.avatarUrl, paused: m.paused, me: m.email.toLowerCase() === active.userEmail.toLowerCase() }))
    : [];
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
            <button onClick={() => setAskEnd(true)} disabled={busy} aria-label={busy ? tr("shift.ending") : tr("shift.end")} className="shift-pill shift-ico is-stop">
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
        {/* Möchte die eigene KI etwas eintragen, wartet es gleich hier. */}
        <KiWishes onlyWaiting />
        <StartReleases />
        {/* Heute (Stefan, 15.12.2026): gleiche Karte wie in der App, siehe DayCard. */}
        <DayCard
          after={planEntries.filter((x) => x.date > dayKeyNow).sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))[0]}
          loaded={planLoaded}
          firstSite={isAdminUser && sitesLoaded && sites.length === 0}
          shift={active || null}
          entries={todayEntries}
          doneIds={doneIds}
          ended={endedToday}
          current={currentEntry}
          objectName={active ? activeObjectName || "" : currentEntry ? entryName(currentEntry) : chosen !== label && doneToday.has(label.trim().toLowerCase()) ? "" : label.trim()}
          fresh={freshData}
          freshMap={freshSpot ? <GoogleMap markers={[{ id: "neu", lat: freshSpot.lat, lng: freshSpot.lng, label: freshSpot.name }]} height={190} plain /> : null}
          onStartSite={(name) => askToStart(name)}
          clock={timerText(active ? Math.max(0, grossActive - breakMsTotal(active, nowMs)) : 0)}
          pauseClock={openBreak ? timerText(serverNow() - new Date(openBreak.startAt).getTime()) : ""}
          breakText={active && breakMsTotal(active, nowMs) >= 60_000 ? formatDuration(breakMsTotal(active, nowMs)) : ""}
          startedAt={active ? clockTime(active.startAt) : ""}
          pausedAt={openBreak ? clockTime(openBreak.startAt) : ""}
          crew={dayCrew}
          place={(() => {
            const name = active ? activeObjectName : currentEntry ? entryName(currentEntry) : label.trim();
            const s = name ? sites.find((x) => x.name.toLowerCase() === name.toLowerCase()) : undefined;
            return s ? { name: s.name, address: s.address, lat: s.lat, lng: s.lng } : null;
          })()}
          map={mapMarkers.length > 0 ? <GoogleMap markers={mapMarkers} height={190} plain /> : null}
          busy={busy}
          rowRef={timerRowRef}
          onSelect={(e) => {
            setPickedEntry(e.id);
            setLabel(entryName(e));
          }}
          onStartEntry={(e) => {
            setPickedEntry(e.id);
            setLabel(entryName(e));
            askToStart(entryName(e));
          }}
          onOpen={(e) =>
            e
              ? window.dispatchEvent(new CustomEvent("schifta:shift-detail", { detail: { id: e.id } }))
              : active
                ? window.dispatchEvent(new CustomEvent("schifta:shift-detail", { detail: { shiftId: active.id } }))
                : window.dispatchEvent(new CustomEvent("schifta:go", { detail: { tab: "timesheet" } }))
          }
          onCalendar={() => window.dispatchEvent(new CustomEvent("schifta:go", { detail: { tab: "schedule" } }))}
          onStart={() => (currentEntry ? askToStart(entryName(currentEntry)) : label.trim() ? askToStart() : sites.length ? setWhere("start") : askToStart())}
          onPlace={sites.length ? () => setWhere(active ? "change" : "start") : undefined}
          isAdmin={isAdminUser}
          onPause={() => void act("pause")}
          onResume={() => void act("resume")}
          onEnd={() => setAskEnd(true)}
        />
        {cheer && (
          <p className="mt-3 rounded-2xl bg-primary-faint px-4 py-3 text-[14px] font-semibold text-primary">
            {cheer}
          </p>
        )}
        {locBlock && (
          <p role="alert" className="mt-3 text-[15px] font-semibold text-danger">
            <span>
              Ohne Standort startet keine Schicht. Deine Firma verlangt ihn beim Start, erfasst wird nur dieser eine Punkt.
              Erlaube den Standort für Stundello im Browser oder in den Einstellungen deines Geräts und starte noch einmal.
            </span>
          </p>
        )}
        {hint && <p className="mt-3 text-[14px] text-soft">{hint}</p>}
        {afterCard}

      </section>

      <StartPlace
        open={where !== null}
        mode={where || "start"}
        sites={sites}
        current={active?.label}
        onClose={() => setWhere(null)}
        onPick={(name, go) => {
          const change = where === "change";
          setWhere(null);
          const entry = name ? todayEntries.find((e) => isOpenEntry(e) && entryName(e).toLowerCase() === name.toLowerCase()) : undefined;
          if (change) void moveShift(name || "");
          // Auswählen startet nichts: erst „Schicht starten" auf der Karte.
          else if (name && !go) { setPickedEntry(entry?.id || ""); setLabel(name); setChosen(name); }
          else askToStart(name || "");
        }}
      />
      <FarStart
        info={far}
        busy={busy}
        onClose={() => setFar(null)}
        freshGeo={getGeoFresh}
        onStart={(why, opts) => { const f = far; if (f) void act("start", f.label, { far: why, unplanned: opts?.unplanned }); }}
        onOther={() => { setFar(null); setWhere("start"); }}
        onPlan={() => { setFar(null); window.dispatchEvent(new CustomEvent("schifta:go", { detail: { tab: "schedule" } })); }}
        onNotify={() => {
          const f = far;
          setFar(null);
          if (!f) return;
          setArrive({ label: f.label, site: f.site || f.label, limitM: f.limitM || 1000 });
          setHint(tr("weit.watch", { site: f.site || f.label }));
        }}
      />
      <NativeConfirm
        open={there !== null}
        title={tr("weit.there.title")}
        message={tr("weit.there.msg", { site: there || "" })}
        confirmLabel="Starten"
        cancelLabel="Abbrechen"
        busy={busy}
        onCancel={() => setThere(null)}
        onConfirm={() => { const l = there; setThere(null); if (l !== null) void act("start", l); }}
      />
      <EndClock open={askEnd} shift={active || null} plan={planEntries} onClose={closeEnd} onEnd={(early) => { setAskEnd(false); void act("stop", undefined, { early }); }} />
      <StartClock
        open={askStart !== null}
        site={(askStart?.label || label).trim()}
        range={(() => { const n = (askStart?.label || label).trim().toLowerCase(), e = n ? todayEntries.find((x) => entryName(x).toLowerCase() === n) : undefined; return e ? (e.endTime ? `${e.startTime} – ${e.endTime}` : e.startTime) : undefined; })()}
        busy={busy}
        onClose={closeStart}
        onStart={() => {
          const a = askStart;
          setAskStart(null);
          void act("start", a?.label);
        }}
      />
      <ShiftSheet
        shift={allShifts.find((x) => x.id === sheetShiftId) || null}
        onClose={() => setSheetShiftId(null)}
        locText={(sh, geo) => stampLocationText(sh, sites, geo)}
        activeId={active?.id}
        busy={busy}
        onStart={(l) => {
          setSheetShiftId(null);
          askToStart(l || "");
        }}
        onStop={() => {
          setSheetShiftId(null);
          setAskEnd(true);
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
                  {s.approval?.status === "zurueck" && <TimeFix shift={s} onDone={onChanged} />}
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
