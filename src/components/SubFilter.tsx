"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { subFilter, type SubDef, type SubOption } from "@/lib/sub-filter";

/**
 * Unterauswahl statt zweiter Reiter-Reihe (Stefan, 21.12.2026). Regel in AGENTS.md
 * („Eine Reiter-Reihe"): Steht über der Seite die Leiste, wandert die Auswahl in den
 * gewählten Reiter. Sonst ist sie eine einzelne Kapsel, die sich nach unten auffächert.
 */
export function Chev({ open }: { open?: boolean }) {
  return (
    <svg className={`sub-chev ${open ? "is-open" : ""}`} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 9.5l6 6 6-6" />
    </svg>
  );
}

/** Die aufklappende Fläche mit den Möglichkeiten. `x`/`cx` richten sie unter dem Reiter aus. */
export function SubTray({ open, def, onPick, anchor }: { open: boolean; def: SubDef | null; onPick: (id: string) => void; anchor?: () => { left: number; center: number; width: number } | null }) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; cx: number } | null>(null);
  const n = def?.options.length || 0;
  useLayoutEffect(() => {
    const fit = () => {
      const el = box.current;
      const a = anchor?.();
      if (!el || !a) { setPos(null); return; }
      const x = Math.max(0, Math.min(a.left, a.width - el.offsetWidth));
      setPos({ x, cx: Math.max(18, Math.min(el.offsetWidth - 18, a.center - x)) });
    };
    fit();
    if (!open) return;
    // Fenster wird schmaler oder breiter, während die Fläche offen ist: neu ausrichten.
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, n, def?.value]);
  return (
    <div className={`sub-tray ${open && def ? "is-open" : ""}`} inert={!open}>
      <div>
        {def && (
          <div ref={box} className={`sub-tray-in ${pos ? "has-stem" : ""}`} role="group" aria-label={def.label} style={pos ? ({ marginLeft: pos.x, "--cx": `${pos.cx}px` } as React.CSSProperties) : undefined}>
            {def.options.map((o, i) => (
              <button key={o.id} type="button" aria-pressed={o.id === def.value} style={{ "--i": i } as React.CSSProperties} onClick={() => onPick(o.id)}>
                {o.label}{o.n ? <b>{o.n}</b> : null}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function SubFilter({ label, value, base = "", options, onPick, inline = false, bare = false, fallback }: {
  /** Wonach gewählt wird („Objekt", „Art"). */
  label: string;
  value: string;
  /** Der Wert für „alles"; steht er, zeigt die Kapsel nur das Wort der Auswahl. */
  base?: string;
  options: SubOption[];
  onPick: (id: string) => void;
  /** Immer auf der Seite selbst zeigen, auch wenn darüber eine Leiste steht. */
  inline?: boolean;
  /** Ohne eigene Zeile: Kapsel und Fläche fügen sich in eine `.fold-row` der Seite. */
  bare?: boolean;
  /** Was ohne Leiste darüber an dieser Stelle steht (z. B. der bisherige Umschalter). Ohne Angabe: die Kapsel. */
  fallback?: React.ReactNode;
}) {
  const pick = useRef(onPick);
  pick.current = onPick;
  const hosted = useSyncExternalStore(subFilter.subscribe, subFilter.hosted, () => false) && !inline;
  const [open, setOpen] = useState(false);
  const sig = options.map((o) => `${o.id}:${o.label}:${o.n || 0}`).join("|");
  const def: SubDef = { label, value, base, options, pick: (id) => pick.current(id) };
  const keep = useRef(def);
  keep.current = def;
  useEffect(() => {
    if (inline || options.length < 2) return;
    const d = keep.current;
    subFilter.set(d);
    return () => subFilter.clear(d);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inline, label, value, base, sig]);
  if (hosted || options.length < 2) return null;
  if (fallback !== undefined) return <>{fallback}</>;
  const now = options.find((o) => o.id === value);
  const body = (
    <>
      <button type="button" className={`fold-head ${value !== base ? "is-set" : ""}`} aria-expanded={open} aria-label={`${label}: ${now?.label || ""}`} onClick={() => setOpen((v) => !v)}>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M4 7h16M7 12h10M10 17h4" /></svg>
        <span>{now?.label || label}</span>
        <Chev open={open} />
      </button>
      <SubTray open={open} def={def} onPick={(id) => { pick.current(id); setOpen(false); }} />
    </>
  );
  return bare ? body : <div className="fold-row">{body}</div>;
}
