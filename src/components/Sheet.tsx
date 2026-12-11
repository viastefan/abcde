"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Bottom-Sheet nach dem Festag-Muster (11.12.2026): schwebende Karte
 * mit Abstand links/rechts/unten (NICHT bildschirmbreit), Drag-Handle
 * (36 × 4 px), Backdrop-Abdunkelung, Schließen per Ziehen (Schwelle
 * 72 px, das Sheet folgt dem Finger), Backdrop-Tipp oder Escape.
 * Standard-Sheet für die ganze App (Profil, Firma anlegen, …).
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
    <div className="fixed inset-0 z-[80] flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={label}>
      <button
        type="button"
        aria-label="Schließen"
        onClick={onClose}
        className="absolute inset-0 bg-[#0f1218]/40"
      />
      <div
        className="animate-sheet relative mx-3 mb-3 max-h-[86dvh] overflow-hidden rounded-[28px] bg-white shadow-pop ring-1 ring-line sm:mx-auto sm:w-full sm:max-w-xl"
        style={{
          transform: dragY ? `translateY(${dragY}px)` : undefined,
          transition: dragging ? "none" : "transform 220ms cubic-bezier(0.16, 1, 0.3, 1)",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        <div
          className="flex cursor-grab touch-none justify-center pb-1 pt-2.5 active:cursor-grabbing"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          role="button"
          aria-label="Nach unten ziehen zum Schließen"
        >
          <span className="drag-handle h-1 w-9 rounded-full" aria-hidden />
        </div>
        <div className="max-h-[calc(86dvh-28px)] overflow-y-auto px-5 pb-6">{children}</div>
      </div>
    </div>
  );
}
