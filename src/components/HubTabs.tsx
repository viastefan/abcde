"use client";

/**
 * Leiste über einer Seite (Stefan, 15.12.2026: „über 20 Unterseiten sind zu viel").
 * Links stehen nur noch acht Bereiche; was zusammengehört, liegt hier
 * nebeneinander. Der gewählte Punkt gleitet, am Handy wischt man die Leiste.
 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { subFilter } from "@/lib/sub-filter";
import { Chev, SubTray } from "./SubFilter";

export type HubPage = { key: string; label: string; active: boolean; go: () => void; badge?: number };

export default function HubTabs({ pages, label }: { pages: HubPage[]; label: string }) {
  const rail = useRef<HTMLDivElement>(null);
  const on = pages.find((p) => p.active)?.key;
  // Unterauswahl der Seite (SubFilter): sitzt im gewählten Reiter, die Möglichkeiten klappen darunter auf.
  const sub = useSyncExternalStore(subFilter.subscribe, subFilter.get, () => null);
  const [open, setOpen] = useState(false);
  const shown = pages.length >= 2;
  // Vor dem ersten Bild anmelden, sonst blitzt auf der Seite kurz die eigene Auswahl auf.
  useLayoutEffect(() => (shown ? subFilter.host() : undefined), [shown]);
  useEffect(() => setOpen(false), [on]);
  useEffect(() => { if (!sub) setOpen(false); }, [sub]);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const out = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest?.(".hub")) setOpen(false); };
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", out);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("pointerdown", out); };
  }, [open]);
  const set = sub && sub.value !== sub.base ? sub.options.find((o) => o.id === sub.value)?.label : "";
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
  }, [on, pages.length, set, Boolean(sub)]);
  if (pages.length < 2) return null;
  return (
    <nav className="hub" aria-label={label}>
      <div className="hub-rail" ref={rail}>
        <i aria-hidden />
        {pages.map((p) => (
          <button key={p.key} type="button" aria-current={p.active ? "page" : undefined} aria-expanded={p.active && sub ? open : undefined} className={p.active && sub ? "has-sub" : undefined} onClick={p.active && sub ? () => setOpen((v) => !v) : p.go}>
            {p.label}{p.badge ? <b>{p.badge}</b> : null}
            {p.active && sub && <>{set ? <em>{set}</em> : null}<Chev open={open} /></>}
          </button>
        ))}
      </div>
      <SubTray
        open={open}
        def={sub}
        onPick={(id) => { sub?.pick(id); setOpen(false); }}
        anchor={() => {
          const r = rail.current;
          const b = r?.querySelector<HTMLElement>("[aria-current]");
          if (!r || !b || window.innerWidth < 1024) return null;
          return { left: b.offsetLeft, center: b.offsetLeft + b.offsetWidth / 2, width: r.parentElement?.clientWidth || r.clientWidth };
        }}
      />
    </nav>
  );
}
