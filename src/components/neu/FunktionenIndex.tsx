"use client";

import Link from "next/link";
import { useState } from "react";
import SiteIcon from "@/components/site/SiteIcon";
import s from "./index.module.css";

export type FkGruppe = { title: string; icon: string; intro: string; features: { title: string; text: string }[]; link?: { href: string; label: string } };

/** Alle Funktionen nach Gruppen: am Rechner links die Gruppen groß, rechts ihr Inhalt auf weißer Karte; am Handy klappt jede Gruppe an ihrer Stelle auf. Der ganze Text steht immer im Dokument (Suchmaschinen). */
export default function FunktionenIndex({ gruppen }: { gruppen: FkGruppe[] }) {
  const [an, setAn] = useState(0);
  return (
    <div className={s.index}>
      {gruppen.map((g, i) => (
        <div key={g.title} data-an={an === i || undefined}>
          <button type="button" aria-expanded={an === i} onClick={() => setAn(an === i && window.matchMedia("(max-width: 820px)").matches ? -1 : i)}>{g.title}<i aria-hidden /></button>
          <div className={s.inhalt}><div>
            <p className={s.intro}><i>{g.icon === "nello" ? <SiteIcon name="zauber" size={30} flach /> : <SiteIcon name={g.icon} size={30} flach />}</i>{g.intro}</p>
            <ul>{g.features.map((f) => <li key={f.title}><h3>{f.title}</h3><p>{f.text}</p></li>)}</ul>
            {g.link && <Link prefetch={false} href={g.link.href}>{g.link.label}</Link>}
          </div></div>
        </div>
      ))}
    </div>
  );
}
