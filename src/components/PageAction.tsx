"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Hauptaktion einer Unterseite (Paket „ui", 13.12.2026): sitzt rechts
 * neben dem Seitentitel — klein (h-10), eine je Seite. Die Ansicht
 * rendert <PageAction>; der Knopf landet per Portal im Titel-Slot der
 * AppShell. Ohne Slot (Ansicht woanders eingebettet) steht er inline.
 */
export const PAGE_ACTION_SLOT = "page-action-slot";

export default function PageAction({
  onClick,
  children,
  label,
  icon = "plus",
}: {
  onClick: () => void;
  children: ReactNode;
  label?: string;
  icon?: "plus" | "upload" | "none";
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setSlot(document.getElementById(PAGE_ACTION_SLOT));
    setReady(true);
  }, []);
  const btn = (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-primary pl-3.5 pr-4 text-[15px] font-semibold text-white transition active:scale-95"
    >
      {icon === "plus" && (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden>
          <path d="M12 5v14M5 12h14" />
        </svg>
      )}
      {icon === "upload" && (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 16V4M6 10l6-6 6 6M5 20h14" />
        </svg>
      )}
      {children}
    </button>
  );
  if (!ready) return null;
  return slot ? createPortal(btn, slot) : <div className="mb-4 flex justify-end">{btn}</div>;
}
