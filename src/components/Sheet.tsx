"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useInstall } from "@/lib/install";

/**
 * Sheet/Dialog der App (11.12.2026):
 * MOBIL: Bottom-Sheet nach dem Festag-Muster — schwebende Karte mit
 * Abstand links/rechts/unten, Schließen per Backdrop-Tipp, Escape
 * oder X-Knopf (der sitzt IMMER oben rechts, Stefan, 22:55 Uhr).
 * DRAG-HANDLER nur in der INSTALLIERTEN App (Stefan, 22:55 Uhr):
 * In der mobilen Web-Version gibt es keinen Zieh-Griff mehr; in der
 * App zieht man das Sheet am Griff nach unten zu (Schwelle 72 px).
 * DESKTOP: Das Pop-up öffnet vertikal mittig als zentrierte Karte.
 *
 * BUG-FIX (22:55 Uhr — „kann die nicht runterfahren"): Die
 * Eintritts-Animation (.animate-sheet, fill-mode both) hielt ihren
 * End-Keyframe transform:translateY(0) dauerhaft ÜBER dem Inline-
 * Transform des Ziehens — der Drag lief ins Leere. Jetzt endet die
 * Animation in einen Ruhezustand ohne Klasse, und die Zieh-Events
 * laufen robust über Fenster-Listener statt Capture auf dem Griff.
 *
 * BUG-FIX (23:44 Uhr — „Einladungs-Pop-up geht nicht"): Das Sheet
 * wird per PORTAL an den Body gehängt. Vorher sass das einzige in
 * einer Ansicht gerenderte Sheet (Firma anlegen / Einladung nutzen,
 * in der HomeView) unter dem .view-in-Container — dessen Eintritts-
 * Animation (rise, fill-mode both) lässt dauerhaft ein transform
 * stehen und macht den Container zum Bezugspunkt für fixed-Elemente:
 * Das Pop-up öffnete versetzt/verzerrt statt über dem ganzen Screen.
 * Das Portal löst die Wurzel für ALLE Sheets.
 */
export default function Sheet({
  open,
  onClose,
  label,
  children,
  size,
  tone,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
  /** „lg" = grosses Sheet (z. B. Projekt anlegen, Stefan 23:48 Uhr). */
  size?: "lg";
  /**
   * „paper" = deckender App-Grund statt Glas-Weiss (Einstellungen,
   * Stefan 12.12.2026, 12:22 Uhr — Muse-Vorlage: dunkler/cremiger
   * Blatt-Grund, Karten setzen sich als Flächen ab). Standard „glass".
   */
  tone?: "glass" | "paper";
}) {
  const { ready, standalone } = useInstall();
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [entered, setEntered] = useState(false);
  const drag = useRef<{ startY: number; lastY: number; lastT: number; vel: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    setEntered(false);
    setDragY(0);
    setDragging(false);
    drag.current = null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;
  if (typeof document === "undefined") return null;

  const canDrag = ready && standalone;

  function onGripDown(e: React.PointerEvent) {
    if (!canDrag) return;
    drag.current = { startY: e.clientY, lastY: 0, lastT: performance.now(), vel: 0 };
    setDragging(true);
    const move = (ev: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const y = Math.max(0, ev.clientY - d.startY);
      const now = performance.now();
      const dt = Math.max(1, now - d.lastT);
      d.vel = 0.7 * d.vel + 0.3 * ((y - d.lastY) / dt);
      d.lastY = y;
      d.lastT = now;
      setDragY(y);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      const d = drag.current;
      drag.current = null;
      setDragging(false);
      setDragY(0);
      if (d && (d.lastY > 72 || (d.lastY > 28 && d.vel > 0.55))) onClose();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  return createPortal(
    <div className="fixed inset-0 z-[80] flex flex-col justify-end sm:items-center sm:justify-center" role="dialog" aria-modal="true" aria-label={label}>
      <button
        type="button"
        aria-label="Schließen"
        onClick={onClose}
        className="absolute inset-0 bg-[#0f1218]/40"
      />
      <div
        onAnimationEnd={() => setEntered(true)}
        className={`relative ${size === "lg" ? "max-h-[94dvh]" : "max-h-[88dvh]"} w-full overflow-hidden ${tone === "paper" ? "bg-paper shadow-pop" : "bg-white/90 shadow-pop backdrop-blur-xl"} max-sm:rounded-t-[36px] sm:mx-auto sm:mb-0 sm:w-full ${size === "lg" ? "sm:max-w-2xl" : "sm:max-w-xl"} sm:rounded-[28px] ${
          entered ? "" : "animate-sheet"
        }`}
        style={{
          transform: dragY ? `translateY(${dragY}px)` : undefined,
          transition: dragging ? "none" : "transform 220ms cubic-bezier(0.16, 1, 0.3, 1)",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        {/* Drag-Griff NUR in der installierten App (Festag-Muster);
            grosszügige Griffzone, damit der Zug sicher greift. In
            der Web-Version und am Desktop gibt es keinen Griff. */}
        {canDrag && (
          <div
            className="flex cursor-grab touch-none justify-center pb-2 pt-3 active:cursor-grabbing sm:hidden"
            onPointerDown={onGripDown}
            role="button"
            aria-label="Nach unten ziehen zum Schließen"
          >
            <span className="drag-handle h-[5px] w-10 rounded-full" aria-hidden />
          </div>
        )}
        {/* X zum Schließen — IMMER sichtbar (Stefan, 22:55 Uhr). */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Schließen"
          className="absolute right-3.5 top-3.5 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-fill text-soft transition hover:bg-line hover:text-ink active:scale-95"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M5 5l14 14M19 5L5 19" />
          </svg>
        </button>
        <div className={`${size === "lg" ? "max-h-[calc(92dvh-28px)]" : "max-h-[calc(86dvh-28px)]"} overflow-y-auto px-5 pb-6 ${canDrag ? "sm:pt-4" : "pt-4"}`}>{children}</div>
      </div>
    </div>,
    document.body,
  );
}
