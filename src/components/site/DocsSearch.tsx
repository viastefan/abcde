"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

export interface DocsIndexItem { slug: string; title: string; group: string; intro: string; text: string }

const EVT = "schifta:docs-search";

/** Knopf, der die Suche öffnet (Docs-Start und Seitenleiste). */
export function DocsSearchButton({ className = "", label = "Suchen" }: { className?: string; label?: string }) {
  return (
    <button type="button" className={`dh-searchbtn ${className}`} onClick={() => window.dispatchEvent(new Event(EVT))} aria-label={label}>
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></svg>
      <span>{label}</span>
      <kbd aria-hidden>⌘K</kbd>
    </button>
  );
}

/** Suche über alle Docs: ⌘K / Strg+K öffnet, ESC schließt, Enter öffnet den ersten Treffer. */
export default function DocsSearch({ index }: { index: DocsIndexItem[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const inp = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const on = () => setOpen(true);
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); }
      else if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener(EVT, on);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener(EVT, on); window.removeEventListener("keydown", key); };
  }, []);

  useEffect(() => {
    if (!open) return;
    setQ(""); setSel(0);
    const t = setTimeout(() => inp.current?.focus(), 30);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { clearTimeout(t); document.body.style.overflow = prev; };
  }, [open]);

  const hits = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return index.slice(0, 8);
    return index
      .map((p) => {
        const t = p.title.toLowerCase();
        let score = 0;
        for (const w of words) {
          if (t.includes(w)) score += 5; else if (p.intro.toLowerCase().includes(w)) score += 3; else if (p.text.includes(w)) score += 1; else return null;
        }
        return { p, score };
      })
      .filter((x): x is { p: DocsIndexItem; score: number } => !!x)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.p)
      .slice(0, 8);
  }, [q, index]);

  if (!open) return null;
  const go = () => { const h = hits[sel]; if (h) { window.location.href = `/docs/${h.slug}`; setOpen(false); } };
  return (
    <div className="dh-sx" role="dialog" aria-modal="true" aria-label="Docs durchsuchen" onClick={() => setOpen(false)}>
      <div className="dh-sx-box" onClick={(e) => e.stopPropagation()}>
        <div className="dh-sx-in">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></svg>
          <input
            ref={inp} value={q} placeholder="Wonach suchst du?" autoComplete="off" spellCheck={false}
            onChange={(e) => { setQ(e.target.value); setSel(0); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, hits.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); go(); }
            }}
          />
          <button type="button" className="dh-sx-x" onClick={() => setOpen(false)}>esc</button>
        </div>
        <ul className="dh-sx-list">
          {hits.length === 0 && <li className="dh-sx-none">Nichts gefunden. Frag uns direkt, wir antworten persönlich.</li>}
          {hits.map((h, i) => (
            <li key={h.slug}>
              <Link href={`/docs/${h.slug}`} onClick={() => setOpen(false)} onMouseEnter={() => setSel(i)} className={`dh-sx-a${i === sel ? " is-on" : ""}`}>
                <b>{h.title}</b>
                <small>{h.group}</small>
                <span>{h.intro}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
