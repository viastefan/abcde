"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Sheet/Dialog der App (11.12.2026):
 * MOBIL: Bottom-Sheet nach dem Festag-Muster — schwebende Karte mit
 * Abstand links/rechts/unten, Drag-Handle (36 × 4 px), Schließen per
 * Ziehen (Schwelle 72 px), Backdrop-Tipp oder Escape.
 * DESKTOP (Stefan, 15:58 Uhr): KEIN Drag-Handle — das Pop-up öffnet
 * VERTIKAL MITTIG als zentrierte Karte, geschlossen per X-Button,
 * Backdrop-Klick oder Escape.
 */
export default function Sheet({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
}) {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startY = useRef<number | null>(null);
  const lastY = useRef(0);

  useEffect(() => {
    if (!open) return;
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

  function onPointerDown(e: React.PointerEvent) {
    startY.current = e.clientY;
    lastY.current = 0;
    setDragging(true);
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  }
  function onPointerMove(e: React.PointerEvent) {
    if (startY.current === null) return;
    lastY.current = Math.max(0, e.clientY - startY.current);
    setDragY(lastY.current);
  }
  function onPointerUp() {
    if (startY.current === null) return;
    const projected = lastY.current;
    startY.current = null;
    setDragging(false);
    setDragY(0);
    if (projected > 72) onClose();
  }

  return (
    <div className="fixed inset-0 z-[80] flex flex-col justify-end sm:items-center sm:justify-center" role="dialog" aria-modal="true" aria-label={label}>
      <button
        type="button"
        aria-label="Schließen"
        onClick={onClose}
        className="absolute inset-0 bg-[#0f1218]/40"
      />
      <div
        className="animate-sheet relative mx-3 mb-3 max-h-[86dvh] overflow-hidden rounded-[28px] bg-white/90 shadow-pop backdrop-blur-xl sm:mx-auto sm:mb-0 sm:w-full sm:max-w-xl"
        style={{
          transform: dragY ? `translateY(${dragY}px)` : undefined,
          transition: dragging ? "none" : "transform 220ms cubic-bezier(0.16, 1, 0.3, 1)",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        {/* Drag-Handle NUR mobil (Bottom-Sheet); Desktop schließt per X. */}
        <div
          className="flex cursor-grab touch-none justify-center pb-1 pt-2.5 active:cursor-grabbing sm:hidden"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          role="button"
          aria-label="Nach unten ziehen zum Schließen"
        >
          <span className="drag-handle h-[5px] w-10 rounded-full" aria-hidden />
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Schließen"
          className="absolute right-3.5 top-3.5 z-10 hidden h-9 w-9 items-center justify-center rounded-full bg-fill text-soft transition hover:bg-line hover:text-ink sm:flex"
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M5 5l14 14M19 5L5 19" />
          </svg>
        </button>
        <div className="max-h-[calc(86dvh-28px)] overflow-y-auto px-5 pb-6 sm:pt-4">{children}</div>
      </div>
    </div>
  );
}
