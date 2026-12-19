"use client";

import { useEffect, useRef, useState } from "react";

/** „Für LLM kopieren“: die Seite als Markdown in die Zwischenablage, oder direkt in Claude öffnen. */
export default function DocsCopy({ markdown, url }: { markdown: string; url: string }) {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const off = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(markdown); setDone(true); setTimeout(() => setDone(false), 1800); } catch { /* Zwischenablage gesperrt */ }
    setOpen(false);
  };
  const claude = `https://claude.ai/new?q=${encodeURIComponent(`Lies diese Seite und beantworte danach meine Fragen dazu: ${url}`)}`;
  return (
    <div ref={box} className="dh-copy">
      <button type="button" className="dh-copy-b" onClick={copy}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15" /></svg>
        {done ? "Kopiert" : "Für LLM kopieren"}
      </button>
      <button type="button" className="dh-copy-m" aria-label="Mehr" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && (
        <div className="dh-copy-menu" role="menu">
          <button type="button" role="menuitem" onClick={copy}>Als Markdown kopieren</button>
          <a role="menuitem" href={claude} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>In Claude öffnen</a>
        </div>
      )}
    </div>
  );
}
