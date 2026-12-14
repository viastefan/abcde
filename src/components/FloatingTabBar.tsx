"use client";

import type { ReactNode } from "react";

/**
 * Schwebende Tab-Leiste unten (nur Test, 14.12.2026): Liquid-Glass-Pille
 * wie in der Claude-App. Wird nur über den Test-Link (?menu=leiste)
 * eingeblendet; die Sidebar bleibt unverändert daneben bestehen.
 */
export type BarItem = { key: string; label: string; icon: ReactNode; badge?: number; active: boolean; go: () => void };

export default function FloatingTabBar({ items }: { items: BarItem[] }) {
  return (
    <nav className="fbar lg:hidden" aria-label="Hauptmenü">
      <div className="fbar-pill">
        {items.map((it) => (
          <button
            key={it.key}
            type="button"
            onClick={it.go}
            aria-label={it.label}
            aria-current={it.active ? "page" : undefined}
            className={`fbar-b ${it.active ? "is-on" : ""}`}
          >
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              {it.icon}
            </svg>
            {it.badge ? <span className="fbar-badge">{it.badge > 9 ? "9+" : it.badge}</span> : null}
          </button>
        ))}
      </div>
    </nav>
  );
}
