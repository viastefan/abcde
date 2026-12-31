"use client";

import Link from "next/link";
import { useState } from "react";
import { DocsSearchButton } from "./DocsSearch";

export interface DocsSideGroup { id: string; title: string; pages: { slug: string; title: string }[] }

/** Seitenleiste wie im Hilfe-Center: Kollektionen zum Aufklappen, die aktive ist offen. Mobil hinter einem Knopf. */
export default function DocsSide({ groups, active }: { groups: DocsSideGroup[]; active: string }) {
  const activeGroup = groups.find((g) => g.pages.some((p) => p.slug === active))?.id;
  const [open, setOpen] = useState<Record<string, boolean>>(() => (activeGroup ? { [activeGroup]: true } : {}));
  const [menu, setMenu] = useState(false);
  return (
    <aside className="dh-side">
      <button type="button" className="dh-side-toggle" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
        Alle Artikel
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ transform: menu ? "rotate(180deg)" : "none" }}><path d="M6 9l6 6 6-6" /></svg>
      </button>
      <div className={`dh-side-body${menu ? " is-open" : ""}`}>
        <DocsSearchButton className="dh-side-search" />
        <nav aria-label="Docs">
          {groups.map((g) => {
            const on = !!open[g.id];
            return (
              <div key={g.id} className="dh-g">
                <button type="button" className="dh-g-h" aria-expanded={on} onClick={() => setOpen((o) => ({ ...o, [g.id]: !o[g.id] }))}>
                  <span>{g.title}</span>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ transform: on ? "rotate(90deg)" : "none" }}><path d="M9 6l6 6-6 6" /></svg>
                </button>
                {on && (
                  <ul className="dh-g-l">
                    {g.pages.map((p) => (
                      <li key={p.slug}>
                        <Link prefetch={false} href={`/docs/${p.slug}`} aria-current={p.slug === active ? "page" : undefined} className={`dh-a${p.slug === active ? " is-on" : ""}`}>{p.title}</Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
