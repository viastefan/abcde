"use client";

import Link from "next/link";
import { useState } from "react";
import SiteIcon from "./SiteIcon";
import Spitze from "./Spitze";

export type FkGruppe = { title: string; icon: string; intro: string; features: { title: string; text: string }[]; link?: { href: string; label: string } };

/** Alle Funktionen nach Gruppen: am Rechner links die Gruppen groß, rechts ihr Inhalt; am Handy klappt jede Gruppe an ihrer Stelle auf. */
export default function FunktionenIndex({ gruppen }: { gruppen: FkGruppe[] }) {
  const [an, setAn] = useState(0);
  return (
    <div className="fk-index">
      {gruppen.map((g, i) => (
        <div key={g.title} className={`fk-g${an === i ? " ist-an" : ""}`}>
          <button type="button" aria-expanded={an === i} onClick={() => setAn(an === i && window.matchMedia("(max-width: 860px)").matches ? -1 : i)}>
            <span>{g.title}</span>
            <svg viewBox="0 0 16 16" aria-hidden><path d="M8 3v10M3 8h10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
          </button>
          <div className="fk-gi"><div>
            <p><SiteIcon name={g.icon} size={56} /><span>{g.intro}</span></p>
            <ul>{g.features.map((f) => <li key={f.title}><b>{f.title}</b>{f.text}</li>)}</ul>
            {g.link ? <Link prefetch={false} href={g.link.href} className="fk-link">{g.link.label}<Spitze /></Link> : null}
          </div></div>
        </div>
      ))}
    </div>
  );
}
