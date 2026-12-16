"use client";

/**
 * Leiste über einer Seite (Stefan, 15.12.2026: „über 20 Unterseiten sind zu viel").
 * Links stehen nur noch acht Bereiche; was zusammengehört, liegt hier
 * nebeneinander. Der gewählte Punkt gleitet, am Handy wischt man die Leiste.
 */
import { useLayoutEffect, useRef } from "react";

export type HubPage = { key: string; label: string; active: boolean; go: () => void; badge?: number };

export default function HubTabs({ pages, label }: { pages: HubPage[]; label: string }) {
  const rail = useRef<HTMLDivElement>(null);
  const on = pages.find((p) => p.active)?.key;
  useLayoutEffect(() => {
    const r = rail.current;
    const b = r?.querySelector<HTMLElement>("[aria-current]");
    if (!r || !b) return;
    const fit = () => {
      r.style.setProperty("--x", `${b.offsetLeft}px`);
      r.style.setProperty("--w", `${b.offsetWidth}px`);
    };
    fit();
    // Verschwindet eine Zahl, wird die Taste schmaler: die dunkle Fläche geht mit, sonst ist sie rechts abgeschnitten.
    const ro = new ResizeObserver(fit);
    r.querySelectorAll("button").forEach((x) => ro.observe(x));
    r.scrollTo({ left: b.offsetLeft - (r.clientWidth - b.offsetWidth) / 2, behavior: "smooth" });
    return () => ro.disconnect();
  }, [on, pages.length]);
  if (pages.length < 2) return null;
  return (
    <nav className="hub" aria-label={label}>
      <div className="hub-rail" ref={rail}>
        <i aria-hidden />
        {pages.map((p) => (
          <button key={p.key} type="button" aria-current={p.active ? "page" : undefined} onClick={p.go}>
            {p.label}{p.badge ? <b>{p.badge}</b> : null}
          </button>
        ))}
      </div>
    </nav>
  );
}
