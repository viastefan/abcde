"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { enqueueStamp, flushQueue, loadQueue, type QueuedStamp } from "@/lib/offlinequeue";
import { patchShiftWithRetry } from "@/lib/shiftaction";
import { coordsText, osmPointUrl, siteMatchFor } from "@/lib/geo";
import { getActiveSite, getAutoSwitch, setActiveSite as setActiveSiteContext } from "@/lib/site-context";
import { naechsteMotivation } from "@/lib/motivation";
import { naechsterSchlussSatz } from "@/lib/schichtende";
import GoogleMap from "./GoogleMap";
import { breakMsTotal, CONDITION_LABELS, driveMsTotal, formatDuration, netMs, type ConditionLevel, type JobSite, type ScheduleEntry, type Shift } from "@/lib/types";
import { serverNow } from "@/lib/servertime";

const CONDITIONS: ConditionLevel[] = ["leicht", "normal", "stark"];
import { StoryCapture, StoryTimeline } from "./SessionStory";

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
      {/* Nachtrag-Einstieg OBEN (Stefan, 22:12 Uhr): Zeit vergessen?
          Ein Tipp springt zum Nachtrag-Formular und klappt es auf. */}
      <div className="mb-5 flex justify-end">
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent("schifta:open-nachtrag"))}
          className="flex items-center gap-2 rounded-full bg-white px-4 py-2.5 text-[14px] font-bold text-ink card-soft transition active:scale-95"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M12 5v14M5 12h14" />
          </svg>
          Nachtrag einreichen
        </button>
      </div>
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

  const todayMs = useMemo(() => {
    const today = new Date().toDateString();
    return allShifts
      .filter((s) => new Date(s.startAt).toDateString() === today)
      .reduce((sum, s) => sum + netMs(s), 0);
  }, [allShifts]);

  /** Start in die Offline-Schlange legen (Netzfehler) und ehrlich melden. */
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

  async function act(kind: "start" | "pause" | "resume" | "stop") {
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
            body: JSON.stringify({ geo, label }),
          });
        } else if (active) {
          if (active.id.startsWith("offline-")) {
            // Schicht existiert nur auf dem Gerät — direkt in die Schlange.
            queueOffline(kind, geo);
            return;
          }
          res = await patchShiftWithRetry({ id: active.id, action: kind, geo });
          if (!res) networkFail = true;
        }
      } catch {
        networkFail = true;
      }
      if (networkFail) {
        queueOffline(kind, geo);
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
      }
      if (kind === "stop" && active) {
        // Feierabend-Pop-up (Stefan, 12.12.2026, 11:17/11:20 Uhr):
        // „Endlich geschafft!" + immer anderer Abschluss-Satz + Iris
        // + Vertrauens-Siegel (ShiftEndOverlay in der AppShell).
        window.dispatchEvent(
          new CustomEvent("schifta:schichtende", { detail: { satz: naechsterSchlussSatz(), offline: false } }),
        );
        // Spiel-Rückmeldung der Schicht (Coins/Level/Pokale) feiern.
        const data = (await res.clone().json().catch(() => null)) as {
          game?: { coinsAwarded: number; levelUp: boolean; level: { name: string }; newTrophies: { title: string }[] };
        } | null;
        if (data?.game && (data.game.coinsAwarded > 0 || data.game.newTrophies.length)) {
          const parts = [`Feierabend — starke Arbeit! +${data.game.coinsAwarded} Coins`];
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
            color: atSite ? "#1e9e5a" : "#2545d3",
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
              color: "#2545d3",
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

  return (
    <div className="w-full">
      {/* Status-Karte (Bündel 11): Status, Objekt, Standort, Arbeitszeit —
          alles auf einen Blick, ohne Dekor und ohne Erklärtext. */}
      <section>
        {queue.length > 0 && (
          <p className="mb-3 text-[13px] font-medium text-warn">
            {queue.length} {queue.length === 1 ? "Start wartet" : "Starts warten"} auf Sync.
          </p>
        )}
        {/* Standort-Container (Stefan, 20:33 Uhr): Die Karten-Karte
            gehört IMMER oben in die Schicht-Ansicht — auch ohne
            erfassten Standort (dann ehrlicher Platzhalter statt
            Verschwinden). Google-Karte mit Key, sonst die eingebaute
            helle Fallback-Karte (GoogleMap fällt selbst zurück). */}
        {(active || preSite) && (
          // Runde Karte mit Zustand als Glas-Pille darauf (Stefan,
          // 13.12.2026; ersetzt „randlos" vom 11.12.): Die Karte hält den
          // Seitenrand der Seite, alle vier Ecken sind rund, darunter
          // gibt es keinen eigenen Streifen mehr. Die Pille sagt, was
          // die Karte zeigt, und öffnet den Punkt in der Karten-App.
          <div className="relative mb-4 overflow-hidden rounded-card">
            {mapMarkers.length > 0 ? (
              <GoogleMap markers={mapMarkers} height={220} plain />
            ) : (
              <div className="map-ground grid h-[220px] place-items-center px-6 text-center">
                <p className="text-[14px] font-semibold text-soft">Kein Standort an dieser Schicht</p>
              </div>
            )}
            {(() => {
              const point = active ? ownPos : preSite;
              const text = active
                ? liveOptIn && livePos
                  ? `Live-Standort${activeObjectName ? `, ${activeObjectName}` : ""}`
                  : !active.startGeo
                    ? ""
                    : activeMatch
                      ? activeMatch.within
                        ? `Am Objekt, ${distanceText(activeMatch.distanceM)} entfernt`
                        : `${distanceText(activeMatch.distanceM)} vom Objekt entfernt`
                      : `Standort erfasst, ± ${active.startGeo.accuracy ?? "?"} m`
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
                "map-pill absolute bottom-3 left-3 z-10 flex max-w-[calc(100%-1.5rem)] items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-semibold";
              return point ? (
                <a href={osmPointUrl(point.lat, point.lng)} target="_blank" rel="noreferrer" className={cls} aria-label={`${text}, in Karten öffnen`}>
                  {inner}
                </a>
              ) : (
                <p className={cls}>{inner}</p>
              );
            })()}
          </div>
        )}
        {/* Zeiterfassungs-Container (Ansage Stefan, 11.12.2026):
            THEME-ABHÄNGIG hervorgehoben — im Lightmode ein dunkler
            Container (Fast-Schwarz, helle Schrift), im Darkmode
            (prefers-color-scheme) ein heller Container mit dunkler
            Schrift. Die laufende Zeit fällt sofort ins Auge; alle
            Elemente der Karte sind in beiden Themes sauber lesbar. */}
        <div
          className={`clock-card rounded-card px-6 py-7 ${
            active ? (active.status === "paused" ? "is-paused" : "is-running") : ""
          }`}
        >
          {active ? (
            <>
              <p className="flex items-center gap-2 text-[15px] font-semibold">
                {active.status === "paused"
                  ? `In Pause seit ${clockTime(openBreak?.startAt ?? active.startAt)} Uhr`
                  : `Schicht läuft seit ${clockTime(active.startAt)} Uhr`}
                {/* Laufende Schicht deutlich kennzeichnen (Stefan, 22:15 Uhr). */}
                <span
                  className={`ml-auto shrink-0 rounded-full px-3 py-1 text-[13px] font-bold text-white ${
                    active.status === "paused" ? "bg-pause" : "bg-live"
                  }`}
                >
                  {active.status === "paused" ? "Pause" : "Läuft"}
                </span>
              </p>
              {activeObjectName && (
                <p className="mt-3 text-headline font-bold leading-[1.12] tracking-tight">{activeObjectName}</p>
              )}
              {activeSite?.address && <p className="mt-1 text-sm text-paper/60 dark:text-soft">{activeSite.address}</p>}
              {!active.startGeo && (
                <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-paper/50 dark:text-faint">
                  <PinIcon />
                  {stampLocationText(active, sites, active.startGeo)}
                </p>
              )}
              {/* Haupt-Uhr (Bug-Fix, Stefan, 12.12.2026, 11:38 Uhr):
                  Sie zeigte die NETTO-Zeit (abzgl. Fahrzeit) — lief
                  eine Fahrt seit Schichtstart, stand sie ewig auf
                  00:00:00, während „Gesamt" weiterzählte. Jetzt zählt
                  sie die echte Arbeitszeit: Brutto minus Pausen —
                  Fahrzeit IST Arbeitszeit und zählt mit. Die Mini-
                  Zeile darunter („Arbeitszeit · Gesamt … · Fahrt …")
                  ist auf Stefans Ansage komplett raus. */}
              {/* Schrift + Laufweite wie in der Home-Karte/im Header:
                  Display-Schrift (Manrope), ExtraBold, eng gesetzt,
                  tabellarische Ziffern (Timer-Regel 12.12.2026). */}
              <p className="mt-7 font-display text-[58px] font-extrabold leading-none tabular-nums tracking-[-0.05em]">
                {timerText(Math.max(0, grossActive - breakMsTotal(active, nowMs)))}
              </p>
            </>
          ) : (
            <>
              <p className="flex items-center gap-2 text-[15px] font-semibold text-paper/60 dark:text-soft">
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-paper/30 dark:bg-line" />
                Nicht im Einsatz
              </p>
              {/* Start-Ablauf NEU (Stefan, 23:47 Uhr — „Neu starten",
                  cleaner): Kein Freitext-Feld mehr, wenn die Firma
                  Objekte hat — das Objekt wird per Chip gewählt (s. u.),
                  sein Name steht gross in der Karte wie bei laufender
                  Schicht. Nur ohne hinterlegte Objekte bleibt das
                  Eingabefeld als einzige Möglichkeit. */}
              {preSite ? (
                <>
                  <p className="mt-3 text-headline font-bold leading-[1.12] tracking-tight">{preSite.name}</p>
                  {preSite.address && <p className="mt-1 text-sm text-paper/60 dark:text-soft">{preSite.address}</p>}
                </>
              ) : todayMs > 0 ? (
                <>
                  <p className="mt-4 text-hero font-bold leading-none tabular-nums tracking-tight">
                    {timerText(todayMs)}
                  </p>
                  <p className="mt-2 text-sm text-paper/60 dark:text-soft">heute gearbeitet</p>
                </>
              ) : null}
              {sites.length === 0 && (
                <input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Ort oder Kunde"
                  aria-label="Ort oder Kunde"
                  className="mt-4 w-full rounded-full bg-white/10 px-5 py-3.5 text-base text-paper outline-none placeholder:text-paper/40 focus:ring-2 focus:ring-primary/60 dark:bg-fill dark:text-ink dark:placeholder:text-faint"
                />
              )}
            </>
          )}
        </div>
        {/* Pausen-Karte: Läuft eine Pause, ist sie ein eigener, unübersehbarer
            Zustand — große laufende Dauer statt nur eines kleinen Toggles. */}
        {active?.status === "paused" && openBreak && (
          <div className="mt-4 rounded-card bg-secondary px-6 py-6 text-center text-white ring-1 ring-secondary">
            <p className="text-[12px] font-bold uppercase tracking-[0.02em] text-white/70">❚❚ Pause läuft</p>
            <p className="mt-2 font-display text-[44px] font-extrabold leading-none tabular-nums tracking-[-0.05em] text-white">
              {timerText(serverNow() - new Date(openBreak.startAt).getTime())}
            </p>
            <p className="mt-2 text-sm font-medium text-white/70">
              seit {clockTime(openBreak.startAt)} Uhr
            </p>
            <button
              onClick={() => act("resume")}
              disabled={busy}
              className="mt-4 w-full rounded-full bg-white px-6 py-3 text-base font-semibold text-secondary transition hover:bg-white/85 disabled:opacity-50"
            >
              Pause beenden
            </button>
          </div>
        )}
        {/* Objekt-Wahl vor dem Start (Stefan, 23:47 Uhr): ruhige
            Chips statt Eingabefeld — ein Tipp wählt das Objekt, ein
            zweiter nimmt die Wahl zurück. Ohne Wahl startet die
            Schicht einfach ohne Objekt. */}
        {!active && sites.length > 0 && (
          <div className="mt-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Objekt wählen">
            {sites.map((s) => {
              const sel = label.trim().toLowerCase() === s.name.toLowerCase();
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setLabel(sel ? "" : s.name)}
                  aria-pressed={sel}
                  className={`shrink-0 rounded-full px-4 py-2.5 text-[14px] font-semibold transition active:scale-[0.98] ${
                    sel ? "bg-primary text-white shadow-pop" : "bg-white text-soft ring-1 ring-line hover:text-ink"
                  }`}
                >
                  {s.name}
                </button>
              );
            })}
          </div>
        )}
        {/* Aktionen (Bündel 11): EIN großer Stopp-Knopf, Pause daneben —
            keine Knopf-Galerie mehr. Fahrzeit bleibt als runder
            Icon-Knopf am Rand erreichbar. */}
        {active ? (
          /* Aktionen OHNE gemeinsame Leiste dahinter (Stefan, 20:33 Uhr):
             Die drei Knöpfe stehen frei; Pause ist nur noch das Icon. */
          <div className="mt-4 flex items-center gap-2">
            {active.status === "running" && (
              <button
                onClick={() => act("pause")}
                disabled={busy}
                aria-label="Pause"
                title="Pause"
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white text-ink ring-1 ring-line transition hover:bg-fill disabled:opacity-50"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <rect x="6" y="5" width="4" height="14" rx="1.4" />
                  <rect x="14" y="5" width="4" height="14" rx="1.4" />
                </svg>
              </button>
            )}
            <button
              onClick={() => act("stop")}
              disabled={busy}
              className="flex h-14 flex-1 items-center justify-center gap-2 rounded-full bg-primary text-base font-bold text-white shadow-pop transition hover:bg-primary/85 active:scale-[0.99] disabled:opacity-50"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                <rect x="6" y="6" width="12" height="12" rx="2" />
              </svg>
              {busy ? "Wird beendet …" : "Schicht beenden"}
            </button>
            {/* Der runde Auto-/Fahrzeit-Button rechts neben „Schicht
                beenden" ist RAUS (Stefan, 12.12.2026, 11:38 Uhr) —
                Fahrzeit wird im Schicht-Detail nachgetragen, die
                Haupt-Uhr zählt sie als Arbeitszeit mit. */}
          </div>
        ) : (
          <button
            onClick={() => act("start")}
            disabled={busy}
            className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-primary text-lg font-bold text-white shadow-pop transition hover:bg-primary/85 active:scale-[0.99] disabled:opacity-50"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
              <path d="M8 5.5v13l11-6.5z" />
            </svg>
            {busy ? "Einen Moment …" : "Schicht starten"}
          </button>
        )}
        {cheer && (
          <p className="mt-3 rounded-2xl bg-primary-faint px-4 py-3 text-[14px] font-semibold text-primary">
            {cheer}
          </p>
        )}
        {hint && <p className="mt-3 text-[13px] text-soft">{hint}</p>}

        {/* Heute-Liste (Bündel 11): die Starts des Tages als ruhige
            Zeilen — Start, Pausen, Stopp, jeder mit Standort-Kurzinfo. */}
        {todayCards.length > 0 && (
          <div className="mt-10">
            <h2 className="text-section font-bold tracking-tight">Heute</h2>
            <div className="mt-3 flex flex-col gap-3">
              {todayCards.map(({ shift: s, events }) => (
                <article key={s.id} className="rounded-card bg-white p-5 card-soft">
                  <header className="flex items-baseline justify-between gap-3">
                    <h3 className="min-w-0 text-[16px] font-bold tracking-tight">
                      {s.label || "Schicht"}
                    </h3>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${
                        s.status === "running"
                          ? "bg-live/10 text-live"
                          : "bg-fill text-soft"
                      }`}
                    >
                      {s.status === "running" ? "läuft" : formatDuration(netMs(s))}
                    </span>
                  </header>
                  <ul className="mt-2.5 flex flex-col gap-2">
                    {events.map((ev) => (
                      <li key={ev.key} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <span className="text-[15px] font-medium">{ev.title}</span>
                        <span className="text-[13px] font-medium text-soft">{ev.meta}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        )}
      </section>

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

      {/* Session-Story der laufenden Session — im Fluss unter den Aktionen */}
      {active && (
        <section className="mt-12 lg:mt-0">
          <h2 className="text-section font-bold tracking-tight">Momente dieser Schicht</h2>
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

      {/* Historie — nur anzeigen, wenn es Schichten gibt (Stefan,
          15:27 Uhr: keine leeren Abschnitte). */}
      {done.length > 0 && (
      <section className="mt-12">
        <h2 className="text-section font-bold tracking-tight">Deine Schichten</h2>
          {/* Kompakt + Liquid-Glass-Verblassen unten (Auftrag Punkt 3):
              Die Liste läuft in einer begrenzten Höhe und blendet am
              unteren Rand weich aus (Maske), statt hart abzuschneiden.
              Zeilen sind auf eine Hauptzeile verdichtet — Dauer + Tag
              + Zeit, höchstens zwei Status-Chips. */}
          <ul className="mt-4 flex flex-col gap-3">
            {done.slice(0, 14).map((s) => (
              <li key={s.id} className="rounded-card bg-white p-5 card-soft">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="shrink-0 whitespace-nowrap text-[24px] font-extrabold tabular-nums tracking-tight">{formatDuration(netMs(s))}</span>
                  <span className="min-w-0 text-right text-[14px] font-semibold text-soft">
                    {dayLabel(s.startAt)} · {clockTime(s.startAt)}–{s.endAt ? clockTime(s.endAt) : "…"} Uhr
                  </span>
                </div>
                {/* Kopfzeile der Karte: Ort + Freigabe-Status + Details-Knopf.
                    Alles Weitere steckt in den aufklappbaren Details. */}
                <div className="mt-1 flex items-center gap-2.5">
                  {s.label && <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{s.label}</span>}
                  {s.approval?.status === "freigegeben" && (
                    <span className="shrink-0 rounded-full bg-live/10 px-2.5 py-0.5 text-[12.5px] font-bold text-live">Freigegeben</span>
                  )}
                  {s.approval?.status === "zurueck" && (
                    <span className="shrink-0 rounded-full bg-warn/10 px-2.5 py-0.5 text-[12.5px] font-bold text-warn">Zurückgeschickt</span>
                  )}
                  <button
                    type="button"
                    onClick={() => setDetailOpenId(detailOpenId === s.id ? null : s.id)}
                    aria-expanded={detailOpenId === s.id}
                    className="ml-auto shrink-0 text-[14px] font-bold text-primary transition active:opacity-60"
                  >
                    Details {detailOpenId === s.id ? "▾" : "▸"}
                  </button>
                </div>
                {detailOpenId === s.id && (
                <div className="mt-3">
                {/* Logbuch (Stefan, 12.12.2026, 11:19 Uhr, nach dem Pland-
                    Vorbild, in Schiftas cleanem Stil): ruhige Fakten-
                    Zeilen — IST gross, SOLL klein daneben —, Pausen,
                    unten die Leiste „Bezahlte Stunden" als Abschluss
                    und die Siegel-Zeile (fälschungssicher gesichert).
                    KEINE Linien (App-Regel): Trennung nur über Luft. */}
                <div className="overflow-hidden rounded-2xl bg-fill/60 px-4 pb-2 pt-3">
                  <p className="text-[11.5px] font-bold uppercase tracking-[0.02em] text-faint">Logbuch</p>
                  <div className="flex items-baseline justify-between gap-3 pt-1.5">
                    <span className="text-[13.5px] font-semibold text-soft">Datum</span>
                    <span className="text-right text-[14.5px] font-bold tabular-nums">
                      {new Date(s.startAt).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 pt-2.5">
                    <span className="text-[13.5px] font-semibold text-soft">Uhrzeit</span>
                    <span className="flex flex-col items-end">
                      <span className="text-[14.5px] font-bold tabular-nums">
                        {clockTime(s.startAt)} – {s.endAt ? clockTime(s.endAt) : "…"} Uhr
                      </span>
                      {sollFor(s) && (
                        <span className="text-[12px] font-semibold tabular-nums text-faint">
                          Soll {sollFor(s)!.von}{sollFor(s)!.bis ? ` – ${sollFor(s)!.bis}` : ""} Uhr
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 pt-2.5">
                    <span className="text-[13.5px] font-semibold text-soft">Erfasste Zeit</span>
                    <span className="flex flex-col items-end">
                      <span className="text-[14.5px] font-bold tabular-nums">{formatDuration(netMs(s))}</span>
                      {sollFor(s)?.dauerMs != null && (
                        <span className="text-[12px] font-semibold tabular-nums text-faint">
                          Soll {formatDuration(sollFor(s)!.dauerMs!)}
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 pt-2.5">
                    <span className="text-[13.5px] font-semibold text-soft">Pausenzeit</span>
                    <span className="text-[14.5px] font-bold tabular-nums">
                      {formatDuration(breakMsTotal(s))}
                      {s.breakMinutesFixed ? <span className="ml-1.5 text-[12px] font-semibold text-faint">pauschal</span> : null}
                    </span>
                  </div>
                  {driveMsTotal(s) > 0 && (
                    <div className="flex items-baseline justify-between gap-3 pt-2.5">
                      <span className="text-[13.5px] font-semibold text-soft">Fahrzeit</span>
                      <span className="text-[14.5px] font-bold tabular-nums">{formatDuration(driveMsTotal(s))}</span>
                    </div>
                  )}
                  {s.lateEntry && (
                    <div className="flex items-baseline justify-between gap-3 pt-2.5">
                      <span className="text-[13.5px] font-semibold text-soft">Erfassung</span>
                      <span className="text-[14.5px] font-bold">Nachgetragen</span>
                    </div>
                  )}
                  {s.closeout && (
                    <div className="flex items-baseline justify-between gap-3 pt-2.5">
                      <span className="text-[13.5px] font-semibold text-soft">Abschluss</span>
                      <span className="text-right text-[14.5px] font-bold">
                        {CONDITION_LABELS[s.closeout.condition]}
                        {s.closeout.note ? <span className="block text-[12.5px] font-semibold text-soft">„{s.closeout.note}"</span> : null}
                      </span>
                    </div>
                  )}
                  {s.geoFlag && (
                    <p className="pt-2.5 text-[12.5px] font-semibold leading-snug text-warn">
                      Start {s.geoFlag.distanceM} m von „{s.geoFlag.siteName}" (Radius {s.geoFlag.radiusM} m)
                    </p>
                  )}
                  {s.offline && (
                    <p className="pt-2.5 text-[12.5px] font-semibold text-soft">
                      Offline erfasst{s.id.startsWith("offline-") ? " · Sync offen" : ""}
                    </p>
                  )}
                  {s.approval?.status === "zurueck" && s.approval.comment && (
                    <p className="pt-2.5 text-[12.5px] font-semibold leading-snug text-warn">
                      Zurückgeschickt: „{s.approval.comment}"
                    </p>
                  )}
                </div>
                {/* Abschluss-Leiste des Logbuchs: die bezahlten Stunden. */}
                <div className="mt-3 flex items-center justify-between rounded-2xl bg-ink px-4 py-3.5">
                  <span className="text-[14px] font-bold text-white">Bezahlte Stunden</span>
                  <span className="text-[19px] font-extrabold tabular-nums text-white">{formatDuration(netMs(s))}</span>
                </div>
                {/* Siegel-Zeile (Vertrauens-Moment, Stefan, 11:20 Uhr):
                    Die Sicherung ist im Detail sichtbar, nicht nur im
                    Pop-up. */}
                <p className="mt-2.5 flex items-center gap-1.5 text-[12.5px] font-semibold text-soft">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--color-live, #2e7d46)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />
                    <path d="M9 12l2 2 4-4.5" />
                  </svg>
                  Fälschungssicher im Protokoll gesichert
                  {s.employeeSignature ? " · Unterschrieben" : ""}
                </p>
                {/* Start-Standorte der Schicht (Bündel 11): wo ein- und
                    beendet wurde — Koordinaten + Karten-Link. */}
                {(s.startGeo || s.endGeo) && (
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-faint">
                    {s.startGeo && (
                      <span className="inline-flex items-center gap-1">
                        <PinIcon /> Start {coordsText(s.startGeo)}{" "}
                        <a
                          href={osmPointUrl(s.startGeo.lat, s.startGeo.lng)}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-soft underline decoration-line underline-offset-2 transition hover:text-ink"
                        >
                          Karte
                        </a>
                      </span>
                    )}
                    {s.endGeo && (
                      <span className="inline-flex items-center gap-1">
                        <PinIcon /> Stopp {coordsText(s.endGeo)}{" "}
                        <a
                          href={osmPointUrl(s.endGeo.lat, s.endGeo.lng)}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-soft underline decoration-line underline-offset-2 transition hover:text-ink"
                        >
                          Karte
                        </a>
                      </span>
                    )}
                  </p>
                )}
                {/* Jede Pause als eigene, feste Zeile — Von–Bis + Dauer,
                    getrennt von der Arbeitszeit ausgewiesen. */}
                {(s.breaks || []).length > 0 && (
                  <ul className="mt-2 flex flex-col gap-1">
                    {(s.breaks || []).map((b) => (
                      <li key={b.id} className="text-[13px] font-semibold text-pause">
                        ❚❚ Pause {clockTime(b.startAt)}–{b.endAt ? clockTime(b.endAt) : "…"} Uhr
                        {b.endAt
                          ? ` · ${formatDuration(new Date(b.endAt).getTime() - new Date(b.startAt).getTime())}`
                          : ""}
                        {b.startGeo ? " · Standort ✓" : ""}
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
                  <div className="mt-4 pt-3.5">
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
                  <div className="mt-3 pt-3.5">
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
                  <div className="mt-3 pt-3">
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
                </div>
                )}
              </li>
            ))}
          </ul>
      </section>
      )}
    </div>
  );
}
